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
      const allTags = [...item.ai_tags, ...item.custom_tags];
      const tagMatch = allTags.some((t) => t.includes(q));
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
              const isAdding = addingId === item.id;
              const label =
                item.setup_note ||
                [...item.custom_tags, ...item.ai_tags].join(", ") ||
                "Vault pose";

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={alreadyAdded || isAdding}
                  onClick={() => onAddInspiration(item)}
                  className={`group text-left border bg-white overflow-hidden flex flex-col justify-between transition ${
                    alreadyAdded
                      ? "border-red-600/70 opacity-80 cursor-default"
                      : isAdding
                      ? "border-yellow-400 bg-yellow-50/40"
                      : "border-zinc-300 hover:border-zinc-950 cursor-pointer"
                  }`}
                >
                  <div>
                    <div className="relative w-full h-36 border-b border-zinc-100 bg-zinc-100 flex items-center justify-center p-1.5">
                      <img
                        src={item.image_url}
                        alt={label}
                        className="max-w-full max-h-full object-contain"
                        loading="lazy"
                      />

                      <span
                        className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                          alreadyAdded
                            ? "border-red-600 bg-red-600 text-white"
                            : isAdding
                            ? "border-zinc-950 bg-yellow-400 text-zinc-950"
                            : "border-zinc-950 bg-white/95 text-zinc-950 group-hover:bg-yellow-400"
                        }`}
                      >
                        {alreadyAdded ? "Added" : isAdding ? "Adding..." : "+ Add"}
                      </span>
                    </div>

                    {item.setup_note && (
                      <p className="p-2 text-[11px] text-zinc-800 line-clamp-2 leading-snug">
                        {item.setup_note}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
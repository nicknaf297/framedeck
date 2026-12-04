"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import UploadInspirationModal from "@/components/UploadInspirationModal";
import VaultTab from "@/components/VaultTab";
import ProjectsTab from "@/components/ProjectsTab";
import type { Inspiration } from "@/types/database";

type ActiveTab = "vault" | "projects";

export default function FrameDeckHomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("vault");
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [hasActiveProject, setHasActiveProject] = useState(false);

  const [inspirations, setInspirations] = useState<Inspiration[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<Inspiration | null>(null);
  const [editingNote, setEditingNote] = useState("");
  const [isUpdatingNote, setIsUpdatingNote] = useState(false);

  const fetchInspirations = async () => {
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("inspirations")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setInspirations((data as Inspiration[]) || []);
    } catch (err) {
      console.error("Error loading inspirations:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInspirations();
  }, []);

  const openDetailModal = (item: Inspiration) => {
    setActiveItem(item);
    setEditingNote(item.setup_note || "");
  };

  const handleUpdateNote = async () => {
    if (!activeItem) return;
    setIsUpdatingNote(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("inspirations")
        .update({ setup_note: editingNote.trim() })
        .eq("id", activeItem.id);

      if (error) throw error;

      setInspirations((prev) =>
        prev.map((item) =>
          item.id === activeItem.id
            ? { ...item, setup_note: editingNote.trim() }
            : item
        )
      );
      setActiveItem((prev) =>
        prev ? { ...prev, setup_note: editingNote.trim() } : null
      );
    } finally {
      setIsUpdatingNote(false);
    }
  };

  const handleDelete = async (item: Inspiration) => {
    const confirmed = window.confirm("Delete this inspiration photo?");
    if (!confirmed) return;

    const supabase = getSupabaseClient();
    await supabase.storage.from("inspirations").remove([item.storage_path]);
    await supabase.from("inspirations").delete().eq("id", item.id);

    setInspirations((prev) => prev.filter((i) => i.id !== item.id));
    setActiveItem(null);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 pb-24">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-zinc-200 px-4 pt-3.5 pb-3">
        <div className="max-w-5xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-6 bg-red-600" />
              <h1 className="text-lg font-bold tracking-tight uppercase">
                FrameDeck
              </h1>
            </div>

            {activeTab === "vault" ? (
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="border border-zinc-950 bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-zinc-950 transition"
              >
                + Add Pose
              </button>
            ) : (
              !hasActiveProject && (
                <button
                  type="button"
                  onClick={() => setIsCreatingProject((prev) => !prev)}
                  className={`border px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    isCreatingProject
                      ? "border-red-600 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white"
                      : "border-zinc-950 bg-yellow-400 text-zinc-950 hover:bg-yellow-300"
                  }`}
                >
                  {isCreatingProject ? "Cancel" : "+ New Shoot"}
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-2 border border-zinc-950 bg-zinc-100">
            <button
              type="button"
              onClick={() => {
                setActiveTab("vault");
                setIsCreatingProject(false);
              }}
              className={`py-2 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === "vault"
                  ? "bg-zinc-950 text-white"
                  : "bg-white text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Vault ({inspirations.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("projects")}
              className={`border-l border-zinc-950 py-2 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === "projects"
                  ? "bg-zinc-950 text-white"
                  : "bg-white text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Projects
            </button>
          </div>
        </div>
      </header>

      {activeTab === "vault" ? (
        <VaultTab
          inspirations={inspirations}
          loading={loading}
          onSelectInspiration={openDetailModal}
        />
      ) : (
        <ProjectsTab
          vaultItems={inspirations}
          isCreating={isCreatingProject}
          onSetCreating={setIsCreatingProject}
          onActiveProjectChange={setHasActiveProject}
        />
      )}

      <UploadInspirationModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={(newItem) => setInspirations((prev) => [newItem, ...prev])}
      />

      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto border border-zinc-950 bg-white p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 bg-red-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                  Shot Reference & Setup
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="border border-zinc-300 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-950 hover:text-zinc-950"
              >
                Close
              </button>
            </div>

            <div className="border border-zinc-200 bg-zinc-100">
              <img
                src={activeItem.image_url}
                alt="Selected reference"
                className="w-full max-h-[50vh] object-contain mx-auto"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[...activeItem.custom_tags, ...activeItem.ai_tags].map((tag) => (
                <span
                  key={tag}
                  className="border border-zinc-300 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800"
                >
                  #{tag}
                </span>
              ))}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                Shooting Instructions
              </label>
              <textarea
                rows={3}
                value={editingNote}
                onChange={(e) => setEditingNote(e.target.value)}
                placeholder="Add camera settings, flash angle, or posing cues..."
                className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => handleDelete(activeItem)}
                  className="border border-red-600 px-3 py-2 text-xs font-bold uppercase tracking-wider text-red-600 hover:bg-red-600 hover:text-white transition"
                >
                  Delete Photo
                </button>
                <button
                  type="button"
                  onClick={handleUpdateNote}
                  disabled={isUpdatingNote}
                  className="border border-zinc-950 bg-yellow-400 px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-950 hover:bg-yellow-300 disabled:opacity-50 transition"
                >
                  {isUpdatingNote ? "Saving..." : "Save Note"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
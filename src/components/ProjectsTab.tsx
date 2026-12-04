"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import VaultPickerModal from "@/components/VaultPickerModal";
import type { Inspiration, Project, ProjectShot } from "@/types/database";

interface ProjectWithCounts extends Project {
  totalShots: number;
  takenShots: number;
}

interface EnrichedShot extends ProjectShot {
  inspirations: Inspiration;
}

interface ProjectsTabProps {
  vaultItems: Inspiration[];
  isCreating: boolean;
  onSetCreating: (value: boolean) => void;
  onActiveProjectChange?: (hasActiveProject: boolean) => void;
}

export default function ProjectsTab({
  vaultItems,
  isCreating,
  onSetCreating,
  onActiveProjectChange,
}: ProjectsTabProps) {
  const [projects, setProjects] = useState<ProjectWithCounts[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  // Create project form state
  const [title, setTitle] = useState("");
  const [clientName, setClientName] = useState("");
  const [shootDate, setShootDate] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active project checklist state
  const [shots, setShots] = useState<EnrichedShot[]>([]);
  const [loadingShots, setLoadingShots] = useState(false);
  const [shootMode, setShootMode] = useState(true);
  const [hideTaken, setHideTaken] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [reorderingShotId, setReorderingShotId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  useEffect(() => {
    onActiveProjectChange?.(Boolean(selectedProjectId));
  }, [selectedProjectId, onActiveProjectChange]);

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    setErrorMsg(null);

    try {
      const supabase = getSupabaseClient();
      const { data: projectRows, error: projError } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });

      if (projError) throw projError;

      const list = (projectRows as Project[]) || [];
      if (list.length === 0) {
        setProjects([]);
        return;
      }

      const projectIds = list.map((p) => p.id);
      const { data: shotRows, error: shotsError } = await supabase
        .from("project_shots")
        .select("project_id, is_taken")
        .in("project_id", projectIds);

      if (shotsError) throw shotsError;

      const countsByProject = new Map<
        string,
        { total: number; taken: number }
      >();

      for (const shot of shotRows || []) {
        const current = countsByProject.get(shot.project_id) || {
          total: 0,
          taken: 0,
        };
        current.total += 1;
        if (shot.is_taken) current.taken += 1;
        countsByProject.set(shot.project_id, current);
      }

      setProjects(
        list.map((proj) => {
          const counts = countsByProject.get(proj.id) || {
            total: 0,
            taken: 0,
          };
          return {
            ...proj,
            totalShots: counts.total,
            takenShots: counts.taken,
          };
        })
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load projects.";
      setErrorMsg(msg);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const loadShotsForProject = useCallback(async (projectId: string) => {
    setLoadingShots(true);
    setErrorMsg(null);

    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("project_shots")
        .select("*, inspirations(*)")
        .eq("project_id", projectId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) throw error;

      const validShots = ((data as EnrichedShot[]) || []).filter((s) =>
        Boolean(s.inspirations)
      );
      setShots(validShots);

      const drafts: Record<string, string> = {};
      for (const s of validShots) {
        drafts[s.id] = s.shot_note || "";
      }
      setNoteDrafts(drafts);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load checklist.";
      setErrorMsg(msg);
    } finally {
      setLoadingShots(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadShotsForProject(selectedProjectId);
    } else {
      setShots([]);
      setHideTaken(false);
    }
  }, [selectedProjectId, loadShotsForProject]);

  const syncProjectCounts = useCallback(
    (projectId: string, updatedShots: EnrichedShot[]) => {
      const total = updatedShots.length;
      const taken = updatedShots.filter((s) => s.is_taken).length;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, totalShots: total, takenShots: taken }
            : p
        )
      );
    },
    []
  );

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg("Please enter a project title.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("projects")
        .insert({
          title: title.trim(),
          client_name: clientName.trim(),
          shoot_date: shootDate || null,
          location: location.trim(),
          notes: notes.trim(),
        })
        .select()
        .single();

      if (error) throw error;

      const newProj: ProjectWithCounts = {
        ...(data as Project),
        totalShots: 0,
        takenShots: 0,
      };

      setProjects((prev) => [newProj, ...prev]);
      setTitle("");
      setClientName("");
      setShootDate("");
      setLocation("");
      setNotes("");
      onSetCreating(false);
      setSelectedProjectId(newProj.id);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not create project.";
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    const confirmed = window.confirm(
      "Delete this project and its shot checklist?"
    );
    if (!confirmed) return;

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("projects")
      .delete()
      .eq("id", projectId);

    if (!error) {
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (selectedProjectId === projectId) {
        setSelectedProjectId(null);
      }
    }
  };

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const attachedInspirationIds = useMemo(
    () => new Set(shots.map((s) => s.inspiration_id)),
    [shots]
  );

  const visibleShots = useMemo(() => {
    if (!hideTaken) return shots;
    return shots.filter((s) => !s.is_taken);
  }, [shots, hideTaken]);

  const takenCount = useMemo(
    () => shots.filter((s) => s.is_taken).length,
    [shots]
  );

  const handleAddInspirationToProject = async (inspiration: Inspiration) => {
    if (!selectedProjectId || attachedInspirationIds.has(inspiration.id)) {
      return;
    }

    setAddingId(inspiration.id);
    try {
      const supabase = getSupabaseClient();
      const nextSortOrder =
        shots.length > 0
          ? Math.max(...shots.map((s) => s.sort_order)) + 1
          : 0;

      const { data, error } = await supabase
        .from("project_shots")
        .insert({
          project_id: selectedProjectId,
          inspiration_id: inspiration.id,
          is_taken: false,
          shot_note: "",
          sort_order: nextSortOrder,
        })
        .select("*, inspirations(*)")
        .single();

      if (error) throw error;

      const created = data as EnrichedShot;
      const updated = [...shots, created];
      setShots(updated);
      syncProjectCounts(selectedProjectId, updated);
      setNoteDrafts((prev) => ({ ...prev, [created.id]: "" }));
    } catch (err) {
      console.error("Failed to attach shot:", err);
    } finally {
      setAddingId(null);
    }
  };

  const handleMoveShot = async (shotId: string, direction: "up" | "down") => {
    const currentIndex = shots.findIndex((s) => s.id === shotId);
    if (currentIndex === -1) return;

    const targetIndex =
      direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= shots.length) return;

    const previousShots = shots;
    const reordered = [...shots];
    const [moved] = reordered.splice(currentIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    const normalized = reordered.map((item, idx) => ({
      ...item,
      sort_order: idx,
    }));

    setShots(normalized);
    setReorderingShotId(shotId);

    try {
      const supabase = getSupabaseClient();
      const updates = normalized.map((item) =>
        supabase
          .from("project_shots")
          .update({ sort_order: item.sort_order })
          .eq("id", item.id)
      );

      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    } catch (err) {
      console.error("Failed to persist shot order:", err);
      setShots(previousShots);
    } finally {
      setReorderingShotId(null);
    }
  };

  const handleToggleTaken = async (shot: EnrichedShot) => {
    if (!selectedProjectId) return;
    const nextTaken = !shot.is_taken;

    const updated = shots.map((s) =>
      s.id === shot.id ? { ...s, is_taken: nextTaken } : s
    );
    setShots(updated);
    syncProjectCounts(selectedProjectId, updated);

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("project_shots")
      .update({ is_taken: nextTaken })
      .eq("id", shot.id);

    if (error) {
      setShots(shots);
      syncProjectCounts(selectedProjectId, shots);
    }
  };

  const handleSaveShotNote = async (shotId: string) => {
    const noteValue = (noteDrafts[shotId] ?? "").trim();
    setSavingNoteId(shotId);

    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("project_shots")
        .update({ shot_note: noteValue })
        .eq("id", shotId);

      if (error) throw error;

      setShots((prev) =>
        prev.map((s) => (s.id === shotId ? { ...s, shot_note: noteValue } : s))
      );
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleRemoveShot = async (shotId: string) => {
    if (!selectedProjectId) return;

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("project_shots")
      .delete()
      .eq("id", shotId);

    if (!error) {
      const remaining = shots
        .filter((s) => s.id !== shotId)
        .map((item, idx) => ({ ...item, sort_order: idx }));
      setShots(remaining);
      syncProjectCounts(selectedProjectId, remaining);
    }
  };

if (activeProject) {
    const progressPct =
      shots.length > 0 ? Math.round((takenCount / shots.length) * 100) : 0;

    return (
      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {/* Clean Project Header (No Box) */}
        <div className="border-b border-zinc-200 pb-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedProjectId(null)}
              className="text-xs font-bold uppercase tracking-wider text-zinc-600 hover:text-zinc-950"
            >
              ← All Projects
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShootMode((prev) => !prev)}
                className={`border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                  shootMode
                    ? "border-zinc-950 bg-yellow-400 text-zinc-950"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-950"
                }`}
              >
                {shootMode ? "Shoot Mode: ON" : "Shoot Mode: OFF"}
              </button>

              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="border border-zinc-950 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition"
              >
                + Add Poses
              </button>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-xl font-bold leading-tight text-zinc-950 truncate">
                {activeProject.title}
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {[
                  activeProject.client_name &&
                    `For ${activeProject.client_name}`,
                  activeProject.shoot_date,
                  activeProject.location,
                ]
                  .filter(Boolean)
                  .join(" • ") || "Shot Checklist"}
              </p>
            </div>
            <span className="text-xs font-bold text-zinc-950 shrink-0">
              {takenCount}/{shots.length} ({progressPct}%)
            </span>
          </div>

          <div className="h-2 w-full border border-zinc-300 bg-zinc-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {shots.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-zinc-500 truncate">
                {activeProject.notes ||
                  (shootMode
                    ? "Field view — tap Mark Shot Taken as you shoot."
                    : "Prep mode — reorder shots, edit notes, or remove shots.")}
              </span>
              <button
                type="button"
                onClick={() => setHideTaken((prev) => !prev)}
                className="text-xs font-semibold uppercase tracking-wider text-red-600 hover:underline shrink-0"
              >
                {hideTaken ? `Show All (${shots.length})` : "Hide Taken"}
              </button>
            </div>
          )}
        </div>

        {loadingShots ? (
          <div className="space-y-3">
            {[...Array(2)].map((_, idx) => (
              <div
                key={idx}
                className="h-60 border border-zinc-200 bg-zinc-100 animate-pulse"
              />
            ))}
          </div>
        ) : visibleShots.length === 0 ? (
          <div className="border border-zinc-300 bg-white p-10 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-700">
              {shots.length === 0
                ? "No shots added to this project yet."
                : "All shots in this list are marked as taken!"}
            </p>
            {shots.length === 0 ? (
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="border border-zinc-950 bg-yellow-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-950"
              >
                Browse Vault & Add Poses
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setHideTaken(false)}
                className="border border-zinc-950 bg-zinc-950 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
              >
                Show Completed Shots
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleShots.map((shot) => {
              const masterIndex = shots.findIndex((s) => s.id === shot.id);
              const isFirst = masterIndex <= 0;
              const isLast =
                masterIndex === -1 || masterIndex >= shots.length - 1;
              const isMoving = reorderingShotId === shot.id;

              const insp = shot.inspirations;
              const tags = [...insp.custom_tags, ...insp.ai_tags].slice(0, 5);
              const draftValue = noteDrafts[shot.id] ?? "";
              const hasNoteChanged =
                draftValue.trim() !== (shot.shot_note || "");

              return (
                <article
                  key={shot.id}
                  className={`border transition ${
                    shot.is_taken
                      ? "bg-zinc-100/80 border-zinc-300 opacity-85"
                      : "bg-white border-zinc-950"
                  }`}
                >
                  <div className="p-4 flex flex-col space-y-3.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 w-full border-b border-zinc-200 pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                        Shot #{masterIndex + 1}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {shot.is_taken && (
                          <span className="bg-red-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white mr-1">
                            Taken
                          </span>
                        )}

                        {!shootMode && (
                          <>
                            <button
                              type="button"
                              disabled={isFirst || isMoving}
                              onClick={() => handleMoveShot(shot.id, "up")}
                              aria-label={`Move shot ${masterIndex + 1} up`}
                              className="border border-zinc-300 bg-zinc-50 hover:border-zinc-950 hover:bg-yellow-400 disabled:opacity-30 disabled:pointer-events-none px-2 py-0.5 text-xs font-bold text-zinc-950 transition"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={isLast || isMoving}
                              onClick={() => handleMoveShot(shot.id, "down")}
                              aria-label={`Move shot ${masterIndex + 1} down`}
                              className="border border-zinc-300 bg-zinc-50 hover:border-zinc-950 hover:bg-yellow-400 disabled:opacity-30 disabled:pointer-events-none px-2 py-0.5 text-xs font-bold text-zinc-950 transition"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveShot(shot.id)}
                              className="ml-1 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-red-600"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="w-full border border-zinc-200 bg-zinc-100 p-2 flex items-center justify-center">
                      <img
                        src={insp.image_url}
                        alt={tags.join(", ") || `Shot ${masterIndex + 1}`}
                        className={`w-auto object-contain mx-auto ${
                          shootMode ? "max-h-56" : "max-h-40"
                        }`}
                        loading="lazy"
                      />
                    </div>

                    <div className="w-full space-y-3 min-w-0">
                      {insp.setup_note && (
                        <div className="border-l-4 border-yellow-400 bg-zinc-50 px-3 py-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-0.5">
                            Vault Setup Recipe
                          </p>
                          <p className="text-xs sm:text-sm text-zinc-900 leading-relaxed">
                            {insp.setup_note}
                          </p>
                        </div>
                      )}

                      {!shootMode && tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="border border-zinc-300 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {shootMode ? (
                        shot.shot_note && (
                          <div className="border border-zinc-300 bg-yellow-50/60 px-3 py-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 mb-0.5">
                              On-Set Note
                            </p>
                            <p className="text-xs sm:text-sm font-medium text-zinc-950">
                              {shot.shot_note}
                            </p>
                          </div>
                        )
                      ) : (
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600">
                            On-Set / Per-Shot Note
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={draftValue}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [shot.id]: e.target.value,
                                }))
                              }
                              placeholder="e.g. Try wide angle near steps, hold cape..."
                              className="flex-1 min-w-0 border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs sm:text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
                            />
                            {hasNoteChanged && (
                              <button
                                type="button"
                                onClick={() => handleSaveShotNote(shot.id)}
                                disabled={savingNoteId === shot.id}
                                className="border border-zinc-950 bg-zinc-950 hover:bg-zinc-800 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white shrink-0"
                              >
                                {savingNoteId === shot.id ? "..." : "Save"}
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleTaken(shot)}
                        className={`w-full border py-3 text-xs font-bold uppercase tracking-wider transition ${
                          shot.is_taken
                            ? "border-red-600 bg-white text-red-600 hover:bg-red-600 hover:text-white"
                            : "border-zinc-950 bg-yellow-400 text-zinc-950 hover:bg-yellow-300"
                        }`}
                      >
                        {shot.is_taken
                          ? "✓ Taken (Tap to Undo)"
                          : "Mark Shot Taken"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <VaultPickerModal
          isOpen={isPickerOpen}
          onClose={() => setIsPickerOpen(false)}
          vaultItems={vaultItems}
          attachedInspirationIds={attachedInspirationIds}
          addingId={addingId}
          onAddInspiration={handleAddInspirationToProject}
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
      {errorMsg && (
        <div className="border border-red-400 bg-red-50 px-4 py-3 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {isCreating && (
        <form
          onSubmit={handleCreateProject}
          className="border border-zinc-950 bg-white p-5 space-y-4"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-900 border-b border-zinc-200 pb-2">
            Create New Photoshoot
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-1">
                Shoot Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Graduation Portrait Shoot"
                className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-1">
                Subject / Client
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Faiz"
                className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-1">
                Shoot Date
              </label>
              <input
                type="date"
                value={shootDate}
                onChange={(e) => setShootDate(e.target.value)}
                className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-1">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Campus / Park"
                className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 mb-1">
              General Shoot Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Wardrobe ideas, golden hour window, gear checklist..."
              className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="border border-zinc-950 bg-yellow-400 hover:bg-yellow-300 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-950 disabled:opacity-50 transition"
            >
              {submitting ? "Creating..." : "Save Project"}
            </button>
          </div>
        </form>
      )}

      {loadingProjects ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, idx) => (
            <div
              key={idx}
              className="h-28 border border-zinc-200 bg-zinc-100 animate-pulse"
            />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="border border-zinc-300 bg-white p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-zinc-900">
            No shoot projects yet
          </p>
          <p className="text-xs text-zinc-500">
            Tap &ldquo;+ New Shoot&rdquo; to create a checklist and pull poses
            from your Inspiration Vault.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {projects.map((proj) => {
            const pct =
              proj.totalShots > 0
                ? Math.round((proj.takenShots / proj.totalShots) * 100)
                : 0;

            return (
              <div
                key={proj.id}
                className="border border-zinc-300 bg-white p-4 flex flex-col justify-between gap-4 hover:border-zinc-950 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="text-left text-base font-bold text-zinc-950 hover:underline"
                    >
                      {proj.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(proj.id)}
                      className="text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-red-600 px-1 py-0.5"
                      aria-label={`Delete ${proj.title}`}
                    >
                      Delete
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                    {proj.client_name && <span>For {proj.client_name}</span>}
                    {proj.shoot_date && <span>• {proj.shoot_date}</span>}
                    {proj.location && <span>• {proj.location}</span>}
                  </div>

                  {proj.notes && (
                    <p className="text-xs text-zinc-500 line-clamp-2 pt-1">
                      {proj.notes}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-600">
                      {proj.takenShots} / {proj.totalShots} shots taken
                    </span>
                    <span className="font-bold text-zinc-950">{pct}%</span>
                  </div>
                  <div className="h-2 w-full border border-zinc-300 bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="block w-full text-center border border-zinc-950 bg-zinc-950 hover:bg-yellow-400 hover:text-zinc-950 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition"
                    >
                      Open Shoot Checklist →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
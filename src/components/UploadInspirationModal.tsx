"use client";

import { useState, useRef } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { Inspiration } from "@/types/database";

interface UploadInspirationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newItem: Inspiration) => void;
}

const QUICK_TECHNIQUES = [
  "Off-camera flash",
  "Slow shutter",
  "Low angle",
  "85mm bokeh",
  "Wide 24mm",
  "Natural backlight",
];

function slugifyTag(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function downscaleForAi(file: File, maxDim = 1024): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise((resolve) =>
    canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.85)
  );
}

export default function UploadInspirationModal({
  isOpen,
  onClose,
  onSuccess,
}: UploadInspirationModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [aiTags, setAiTags] = useState<string[]>([]);
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [setupNote, setSetupNote] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiWarning, setAiWarning] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setFile(null);
    setPreviewUrl(null);
    setAiTags([]);
    setCustomTags([]);
    setTagInput("");
    setSetupNote("");
    setAiWarning(null);
    setErrorMsg(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const runAiAnalysis = async (selectedFile: File) => {
    setIsAnalyzing(true);
    setAiWarning(null);

    try {
      const aiBlob = await downscaleForAi(selectedFile);
      const formData = new FormData();
      formData.append("image", aiBlob, "preview.jpg");

      const res = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        setAiWarning(
          data.error || "AI tagging unavailable — you can still add manual tags."
        );
        return;
      }

      setAiTags(data.tags || []);
    } catch {
      setAiWarning("Could not connect to AI endpoint — add manual tags below.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setFile(selected);
    setErrorMsg(null);
    setAiTags([]);
    setPreviewUrl(URL.createObjectURL(selected));

    await runAiAnalysis(selected);
  };

  const handleAddCustomTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" && e.key !== ",") return;
    e.preventDefault();

    const cleaned = slugifyTag(tagInput);
    if (cleaned && !customTags.includes(cleaned) && !aiTags.includes(cleaned)) {
      setCustomTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  };

  const appendTechniqueNote = (technique: string) => {
    setSetupNote((prev) => {
      if (!prev.trim()) return technique;
      if (prev.toLowerCase().includes(technique.toLowerCase())) return prev;
      return `${prev.trim()} • ${technique}`;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg("Please select an image first.");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const supabase = getSupabaseClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const storagePath = `${Date.now()}-${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("inspirations")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from("inspirations")
        .getPublicUrl(storagePath);

      const { data: insertedRow, error: insertError } = await supabase
        .from("inspirations")
        .insert({
          image_url: publicUrlData.publicUrl,
          storage_path: storagePath,
          ai_tags: aiTags,
          custom_tags: customTags,
          setup_note: setupNote.trim(),
        })
        .select()
        .single();

      if (insertError) throw insertError;

      onSuccess(insertedRow as Inspiration);
      handleClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save inspiration.";
      setErrorMsg(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto border border-zinc-950 bg-white p-5 text-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 bg-yellow-400 border border-zinc-950" />
            <h2 className="text-sm font-bold uppercase tracking-wider">
              Add Inspiration
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="border border-zinc-300 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-700 hover:border-zinc-950 hover:text-zinc-950"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Image Picker / Preview */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {previewUrl ? (
              <div className="relative border border-zinc-300 bg-zinc-100">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="max-h-64 w-full object-contain mx-auto"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2 right-2 border border-zinc-950 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-950 hover:bg-yellow-400"
                >
                  Change Photo
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center w-full h-44 border border-dashed border-zinc-400 bg-zinc-50 hover:border-zinc-950 hover:bg-yellow-50/40 transition"
              >
                <span className="text-sm font-semibold text-zinc-900">
                  Tap to select a reference photo
                </span>
                <span className="text-xs text-zinc-500 mt-1">
                  JPG, PNG, or WebP from camera roll or screenshot
                </span>
              </button>
            )}
          </div>

          {/* AI Tag Status & Pills */}
          {file && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  AI Detected Tags
                </label>
                {isAnalyzing && (
                  <span className="bg-yellow-300 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-zinc-950 animate-pulse">
                    Analyzing with gemma3:4b...
                  </span>
                )}
              </div>

              {aiWarning && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-300 px-3 py-2">
                  {aiWarning}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5">
                {aiTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 border border-zinc-950 bg-yellow-100 px-2 py-0.5 text-xs font-medium text-zinc-950"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() =>
                        setAiTags((prev) => prev.filter((t) => t !== tag))
                      }
                      className="text-zinc-600 hover:text-red-600 font-bold"
                      aria-label={`Remove ${tag}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
                {!isAnalyzing && aiTags.length === 0 && !aiWarning && (
                  <span className="text-xs text-zinc-500">No AI tags yet.</span>
                )}
              </div>
            </div>
          )}
          {/* Custom Tags */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Custom Tags (Press Enter to add)
            </label>
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleAddCustomTag}
              placeholder="e.g. location, mood, gender, pose, prop"
              className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
            />
            {customTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 border border-zinc-950 bg-zinc-950 px-2 py-0.5 text-xs font-medium text-white"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() =>
                        setCustomTags((prev) => prev.filter((t) => t !== tag))
                      }
                      className="text-zinc-400 hover:text-yellow-400 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Camera / Lighting Setup Notes */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              How to Shoot This (Camera & Lighting Notes)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TECHNIQUES.map((tech) => (
                <button
                  key={tech}
                  type="button"
                  onClick={() => appendTechniqueNote(tech)}
                  className="border border-zinc-300 bg-zinc-50 hover:border-zinc-950 hover:bg-yellow-200 px-2.5 py-1 text-xs font-medium text-zinc-800 transition"
                >
                  + {tech}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={setupNote}
              onChange={(e) => setSetupNote(e.target.value)}
              placeholder="e.g. 1/15s slow shutter with rear-curtain flash, subject walking toward camera..."
              className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-300 px-3 py-2">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={!file || isSaving || isAnalyzing}
            className="w-full border border-zinc-950 bg-yellow-400 py-3 text-xs font-bold uppercase tracking-wider text-zinc-950 hover:bg-yellow-300 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            {isSaving ? "Saving to Vault..." : "Save Inspiration"}
          </button>
        </form>
      </div>
    </div>
  );
}
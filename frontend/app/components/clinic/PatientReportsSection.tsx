/**
 * Patient Clinical Reports & Scans Attachment Section (`PatientReportsSection.tsx`).
 *
 * Lets Doctors attach X-Rays/OPGs, Lab Reports, CBCT Scans, Dental Photos, and PDFs
 * directly to any patient's case and preview them in-site via a frosted Apple Liquid Glass
 * lightbox modal (zero external tabs) or download them in one click.
 */
'use client';

import { FormEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  PatientReportAttachment,
  ReportCategory,
  StoredAppointment,
} from "../../lib/appointmentsStore";
import { IosSelect } from "../ui/IosSelect";
import { IosCollapse } from "../ui/IosMotion";
import {
  useBodyScrollLock,
  useEscapeDismiss,
  useIsClient,
} from "../ui/ResponsivePopup";

const REPORT_CATEGORIES: ReportCategory[] = [
  "X-Ray / OPG",
  "Lab Report",
  "CT / CBCT Scan",
  "Dental Photo",
  "Prescription / Referral",
  "Other",
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

interface PatientReportsSectionProps {
  appointment: StoredAppointment;
  canEdit?: boolean;
  onAppointmentUpdated?: (updated: StoredAppointment) => void;
}

export function PatientReportsSection({
  appointment,
  canEdit = false,
  onAppointmentUpdated,
}: PatientReportsSectionProps) {
  const reports = appointment.reports ?? [];
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReportCategory>("X-Ray / OPG");
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewReport, setPreviewReport] =
    useState<PatientReportAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isClient = useIsClient();
  useBodyScrollLock(Boolean(previewReport));
  useEscapeDismiss(Boolean(previewReport), () => setPreviewReport(null));

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Please choose a PDF or image file.");
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("title", title.trim() || selectedFile.name.replace(/\.[^.]+$/, ""));
      fd.append("category", category);
      if (notes.trim()) fd.append("notes", notes.trim());

      const res = await fetch(
        `/api/doctor/reports/${encodeURIComponent(appointment.id)}`,
        { method: "POST", body: fd }
      );
      const data = (await res.json()) as {
        error?: string;
        appointment?: StoredAppointment;
      };
      if (!res.ok || !data.appointment) {
        setError(data.error || "Could not upload report.");
        return;
      }

      onAppointmentUpdated?.(data.appointment);
      setTitle("");
      setNotes("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setShowUpload(false);
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(reportId: string) {
    setDeletingId(reportId);
    setError(null);
    try {
      const res = await fetch(
        `/api/doctor/reports/${encodeURIComponent(appointment.id)}?reportId=${encodeURIComponent(reportId)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        error?: string;
        appointment?: StoredAppointment;
      };
      if (!res.ok || !data.appointment) {
        setError(data.error || "Could not delete report.");
        return;
      }
      if (previewReport?.id === reportId) setPreviewReport(null);
      onAppointmentUpdated?.(data.appointment);
    } finally {
      setDeletingId(null);
    }
  }

  const getReportUrl = (reportId: string, download = false) =>
    `/api/doctor/reports/${encodeURIComponent(appointment.id)}?reportId=${encodeURIComponent(reportId)}${
      download ? "&download=1" : ""
    }`;

  return (
    <div className="mt-4 rounded-2xl bg-sky-50/60 p-4 ring-1 ring-sky-200/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-950">
          <Paperclip className="h-3.5 w-3.5 text-sky-700" />
          Patient Reports &amp; Scans ({reports.length})
        </p>

        {canEdit && (
          <button
            type="button"
            aria-pressed={showUpload}
            onClick={() => {
              setError(null);
              setShowUpload((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
              showUpload
                ? "bg-ink text-white shadow-sm"
                : "bg-white text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100/70"
            }`}
          >
            {showUpload ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showUpload ? "Cancel" : "Attach Report"}
          </button>
        )}
      </div>

      {error && (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-1.5 text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Upload Report Drawer */}
      {canEdit && (
        <IosCollapse open={showUpload}>
          <form
            onSubmit={handleUpload}
            className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-sky-200/80 sm:grid-cols-2"
          >
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Report Title *
              </span>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., OPG Full Jaw X-Ray, HbA1c Lab Report"
                className="ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
              />
            </label>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Report Category
              </span>
              <IosSelect
                value={category}
                onChange={(v) => setCategory(v as ReportCategory)}
                options={REPORT_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Select File (PDF, JPG, PNG, WEBP · Max 10 MB) *
              </span>
              <input
                ref={fileInputRef}
                type="file"
                required
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  if (file && !title.trim()) {
                    setTitle(file.name.replace(/\.[^.]+$/, ""));
                  }
                }}
                className="ios-input block w-full rounded-xl px-3 py-2 text-xs text-ink file:mr-3 file:rounded-full file:border-0 file:bg-accent/10 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-accent hover:file:bg-accent/20"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Doctor&apos;s Note (optional)
              </span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Shows periapical radiolucency at #46"
                className="ios-input w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
              />
            </label>

            <div className="flex justify-end sm:col-span-2">
              <button
                type="submit"
                disabled={uploading}
                className="liquid-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload & Attach Report"}
              </button>
            </div>
          </form>
        </IosCollapse>
      )}

      {/* Attached Reports List */}
      {reports.length === 0 ? (
        <p className="mt-2 text-xs text-ink-soft">
          No reports or scans attached to this patient yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {reports.map((rep) => {
            const isImage = rep.mimeType.startsWith("image/");
            return (
              <li
                key={rep.id}
                className="flex flex-col gap-2 rounded-xl bg-white/95 px-3.5 py-2.5 text-xs ring-1 ring-black/[0.06] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800">
                    {isImage ? (
                      <ImageIcon className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                        {rep.category}
                      </span>
                      <strong className="truncate text-ink">{rep.title}</strong>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-soft">
                      {rep.fileName} · {formatFileSize(rep.sizeBytes)} ·{" "}
                      {formatDate(rep.uploadedAt)}
                    </p>
                    {rep.notes && (
                      <p className="mt-0.5 text-[11px] text-ink">{rep.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewReport(rep)}
                    className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-ink hover:bg-white"
                  >
                    <Eye className="h-3 w-3 text-accent" />
                    View
                  </button>
                  <a
                    href={getReportUrl(rep.id, true)}
                    className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-ink hover:bg-white"
                  >
                    <Download className="h-3 w-3 text-ink-soft" />
                    Download
                  </a>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={deletingId === rep.id}
                      onClick={() => handleDelete(rep.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* In-Site Apple Liquid Glass Report Preview Lightbox Modal */}
      {isClient &&
        createPortal(
          <AnimatePresence>
            {previewReport && (
              <motion.div
                key="report-preview-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setPreviewReport(null)}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 backdrop-blur-md dark:bg-black/70 sm:p-6"
                role="dialog"
                aria-modal="true"
                aria-label={`Preview report ${previewReport.title}`}
              >
                <motion.div
                  key="report-preview-sheet"
                  initial={{ opacity: 0, scale: 0.94, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/80 bg-white shadow-[0_32px_90px_rgba(15,23,42,0.35)]"
                >
              <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-semibold text-sky-900">
                      {previewReport.category}
                    </span>
                    <span className="font-mono text-[11px] text-ink-soft">
                      {appointment.patientId} · {appointment.fullName}
                    </span>
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-ink sm:text-base">
                    {previewReport.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={getReportUrl(previewReport.id, true)}
                    className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-ink"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewReport(null)}
                    aria-label="Close report preview"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-ink-soft hover:bg-black/[0.12] hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-100/80 p-3 sm:p-5">
                {previewReport.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getReportUrl(previewReport.id)}
                    alt={previewReport.title}
                    className="mx-auto max-h-[72vh] rounded-2xl object-contain shadow-md"
                  />
                ) : (
                  <iframe
                    src={getReportUrl(previewReport.id)}
                    title={previewReport.title}
                    className="h-[72vh] w-full rounded-2xl border border-black/[0.08] bg-white"
                  />
                )}
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

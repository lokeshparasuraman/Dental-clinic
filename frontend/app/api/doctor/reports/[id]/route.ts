/**
 * Doctor Patient Reports & Scans API (`/api/doctor/reports/[id]`).
 *
 * - POST (Doctor-only): Uploads an X-Ray/OPG, Lab Report, CBCT scan, Dental Photo,
 *   or PDF report (`multipart/form-data`, up to 10 MB) and attaches it to the patient's case.
 * - GET (Authenticated clinic staff): Streams the attached PDF/image inline for in-site
 *   viewing or downloads it when `?download=1` is passed.
 * - DELETE (Doctor-only): Deletes an attached report file from disk and case record.
 */
import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  isClinicAuthenticated,
  isDoctorPortalAuthenticated,
} from "@/app/lib/clinicAuth";
import {
  getAppointmentById,
  updateAppointment,
  type PatientReportAttachment,
  type ReportCategory,
} from "@/app/lib/appointmentsStore";
import { getReportsDirCandidates, isReadOnlyFsError } from "@/app/lib/serverStorage";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const VALID_CATEGORIES: ReportCategory[] = [
  "X-Ray / OPG",
  "Lab Report",
  "CT / CBCT Scan",
  "Dental Photo",
  "Prescription / Referral",
  "Other",
];

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "file";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const reportId = searchParams.get("reportId")?.trim() || "";
  const download = searchParams.get("download") === "1";

  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  const report = (appt.reports ?? []).find((r) => r.id === reportId);
  if (!report) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const dirCandidates = getReportsDirCandidates(sanitizeSegment(appt.id));
  const storedFile = path.basename(report.storedName);

  for (const caseDir of dirCandidates) {
    try {
      const buffer = await fs.readFile(path.join(caseDir, storedFile));
      const disposition = download
        ? `attachment; filename="${sanitizeSegment(report.fileName)}"`
        : `inline; filename="${sanitizeSegment(report.fileName)}"`;

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": report.mimeType || "application/octet-stream",
          "Content-Disposition": disposition,
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      // Try next candidate dir
    }
  }

  return NextResponse.json(
    { error: "Report file could not be read from storage." },
    { status: 404 }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Doctor sign-in required (/doctor) to attach reports." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please choose a PDF or image file to upload." },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 10 MB limit. Please upload a smaller scan or PDF." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_MIME[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Only PDF, JPG, PNG, and WEBP report files are supported." },
        { status: 400 }
      );
    }

    const rawTitle = String(formData.get("title") || "").trim();
    const rawCat = String(formData.get("category") || "").trim() as ReportCategory;
    const notes = String(formData.get("notes") || "").trim() || undefined;
    const category: ReportCategory = VALID_CATEGORIES.includes(rawCat)
      ? rawCat
      : "X-Ray / OPG";
    const title = rawTitle || file.name.replace(/\.[^.]+$/, "") || category;

    const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const storedName = `${reportId}${ext}`;
    const arrayBuffer = await file.arrayBuffer();
    const fileBuf = Buffer.from(arrayBuffer);
    const dirCandidates = getReportsDirCandidates(sanitizeSegment(appt.id));
    let written = false;
    for (const caseDir of dirCandidates) {
      try {
        await fs.mkdir(caseDir, { recursive: true });
        await fs.writeFile(path.join(caseDir, storedName), fileBuf);
        written = true;
        break;
      } catch (err) {
        if (!isReadOnlyFsError(err)) throw err;
      }
    }
    if (!written) {
      return NextResponse.json(
        { error: "Report storage is unavailable in this environment." },
        { status: 500 }
      );
    }

    const attachment: PatientReportAttachment = {
      id: reportId,
      title,
      category,
      fileName: file.name || `${sanitizeSegment(title)}${ext}`,
      storedName,
      mimeType: file.type,
      sizeBytes: file.size,
      notes,
      uploadedBy: appt.assignedDoctor || "Doctor",
      uploadedAt: new Date().toISOString(),
    };

    const nextReports = [attachment, ...(appt.reports ?? [])];
    const result = await updateAppointment(id, {
      reports: nextReports,
      historySummary: `Dr. attached ${category}: ${title}`,
    });

    return NextResponse.json(
      { ok: true, report: attachment, appointment: result.appointment },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not upload report. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isDoctorPortalAuthenticated())) {
    return NextResponse.json(
      { error: "Doctor sign-in required (/doctor) to delete reports." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const reportId = searchParams.get("reportId")?.trim() || "";
  if (!reportId) {
    return NextResponse.json({ error: "reportId is required." }, { status: 400 });
  }

  const appt = await getAppointmentById(id);
  if (!appt) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }

  const existing = appt.reports ?? [];
  const target = existing.find((r) => r.id === reportId);
  if (!target) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const storedFile = path.basename(target.storedName);
  for (const caseDir of getReportsDirCandidates(sanitizeSegment(appt.id))) {
    await fs.unlink(path.join(caseDir, storedFile)).catch(() => {});
  }

  const nextReports = existing.filter((r) => r.id !== reportId);
  const result = await updateAppointment(id, {
    reports: nextReports,
    historySummary: `Dr. removed report: ${target.title}`,
  });

  return NextResponse.json({ ok: true, appointment: result.appointment });
}

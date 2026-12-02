"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  documentStatusLabel,
  documentStatusTone,
  pilotDocumentLabel,
} from "@/config/pilot-documents";
import { apiConfig } from "@/config/api";
import { formatDate, formatRelative } from "@/lib/format";
import { getPilotDocumentAccess } from "@/services/data";
import type { PilotDocumentRecord, PilotIdentitySelfie } from "@/types";
import { CheckCircle2, Download, Eye, FileText, ScanFace, XCircle } from "lucide-react";
import { useState } from "react";

function resolveViewUrl(viewPath?: string | null): string | null {
  if (!viewPath) return null;
  if (/^https?:\/\//i.test(viewPath)) return viewPath;
  const origin = apiConfig.socketUrl || apiConfig.baseUrl.replace(/\/api\/v1$/, "");
  return `${origin.replace(/\/$/, "")}${viewPath.startsWith("/") ? viewPath : `/${viewPath}`}`;
}

type PreviewState = { title: string; url: string; mimeType?: string } | null;

export function DocumentReviewGrid({
  documents,
  selfie,
  includeSelfie = true,
  pilotId,
  onReview,
  reviewingId,
}: {
  documents: PilotDocumentRecord[];
  selfie?: PilotIdentitySelfie;
  includeSelfie?: boolean;
  pilotId?: string;
  onReview?: (documentId: string, decision: "APPROVED" | "REJECTED") => void;
  reviewingId?: string | null;
}) {
  const [preview, setPreview] = useState<PreviewState>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);

  const incomplete = documents.filter(
    (d) => d.status === "missing" || d.status === "rejected" || d.status === "expired",
  ).length;
  const selfieIssue =
    includeSelfie && selfie
      ? selfie.status === "missing" || selfie.status === "rejected"
      : false;
  const attention = incomplete + (selfieIssue ? 1 : 0);

  async function openPreview(doc: PilotDocumentRecord) {
    setPreviewError(null);
    // Azure-backed: fetch a short-lived SAS only after admin authorization (audited server-side).
    if (pilotId && doc.id && doc.storedFileId) {
      setPreviewBusyId(doc.id);
      try {
        const access = await getPilotDocumentAccess(pilotId, doc.id);
        const url = access.url ?? access.accessUrl ?? resolveViewUrl(access.viewPath);
        if (!url) throw new Error("No preview URL was returned");
        setPreview({ title: pilotDocumentLabel(doc.type), url, mimeType: access.mimeType ?? doc.mimeType });
      } catch (error) {
        setPreviewError(error instanceof Error ? error.message : "Could not load document preview");
      } finally {
        setPreviewBusyId(null);
      }
      return;
    }
    const legacy = resolveViewUrl(doc.viewPath);
    if (legacy) setPreview({ title: pilotDocumentLabel(doc.type), url: legacy, mimeType: doc.mimeType });
    else setPreviewError("This file has no authorized preview (it may predate secure storage or still be uploading).");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {attention === 0 ? (
          <p className="text-success">All required documents present.</p>
        ) : (
          <p className="text-warning">
            {attention} item{attention === 1 ? "" : "s"} need attention.
          </p>
        )}
      </div>
      {previewError ? <p className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">{previewError}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {documents.map((doc) => {
          const canReview =
            Boolean(pilotId && doc.id && onReview) &&
            doc.status !== "verified" &&
            doc.status !== "missing";
          const isImage = (doc.mimeType ?? "").startsWith("image/");
          return (
            <article
              key={doc.id ?? doc.type}
              className="flex flex-col rounded-xl border border-border bg-ground/60 p-3 transition hover:border-flyt-purple/20"
            >
              <button
                type="button"
                onClick={() => void openPreview(doc)}
                className="mb-3 flex h-28 items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface"
                aria-label={`Preview ${pilotDocumentLabel(doc.type)}`}
              >
                <span className="flex flex-col items-center gap-1.5 text-muted">
                  <FileText className="h-7 w-7 opacity-50" strokeWidth={1.5} />
                  <span className="max-w-[90%] truncate px-2 text-center text-[10px]">
                    {doc.fileName ?? "No file"}
                  </span>
                  {doc.hasFile ? <span className="text-[10px] font-semibold text-flyt-purple">Tap to preview securely</span> : null}
                </span>
              </button>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{pilotDocumentLabel(doc.type)}</p>
                  {doc.uploadedAt ? (
                    <p className="mt-0.5 text-[11px] text-muted">
                      Uploaded {formatRelative(doc.uploadedAt)}
                    </p>
                  ) : null}
                  {doc.expiryDate ? (
                    <p className="mt-0.5 text-[11px] text-muted">
                      Expires {formatDate(doc.expiryDate)}
                    </p>
                  ) : null}
                  {doc.reviewedAt ? (
                    <p className="mt-0.5 text-[11px] text-muted">Reviewed {formatRelative(doc.reviewedAt)}</p>
                  ) : null}
                </div>
                <Badge tone={documentStatusTone(doc.status)}>
                  {documentStatusLabel[doc.status]}
                </Badge>
              </div>
              {doc.rejectionReason ? (
                <p className="mt-2 rounded-md bg-danger-soft px-2 py-1.5 text-xs text-danger">
                  {doc.rejectionReason}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {doc.hasFile ? (
                  <>
                    <Button size="sm" variant="outline" disabled={previewBusyId === doc.id} onClick={() => void openPreview(doc)}>
                      <Eye className="h-3.5 w-3.5" />
                      {previewBusyId === doc.id ? "Loading…" : "Preview"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={previewBusyId === doc.id}
                      onClick={async () => {
                        await openPreview(doc);
                        // Download uses the same short-lived authorized URL opened in preview.
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                  </>
                ) : null}
                {canReview && doc.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewingId === doc.id}
                      onClick={() => onReview?.(doc.id!, "APPROVED")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={reviewingId === doc.id}
                      onClick={() => onReview?.(doc.id!, "REJECTED")}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </>
                ) : null}
              </div>
              {isImage ? <span className="sr-only">Image document</span> : null}
            </article>
          );
        })}

        {includeSelfie && selfie ? (
          <article className="flex flex-col rounded-xl border border-border bg-ground/60 p-3 transition hover:border-flyt-purple/20">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface">
              <div className="flex flex-col items-center gap-1.5 text-muted">
                <ScanFace className="h-7 w-7 opacity-50" strokeWidth={1.5} />
                <span className="text-[10px]">Identity selfie</span>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-ink">Identity selfie</p>
              <Badge tone={documentStatusTone(selfie.status)}>
                {documentStatusLabel[selfie.status]}
              </Badge>
            </div>
            {selfie.rejectionReason ? (
              <p className="mt-2 rounded-md bg-danger-soft px-2 py-1.5 text-xs text-danger">{selfie.rejectionReason}</p>
            ) : null}
          </article>
        ) : null}
      </div>

      <Dialog
        open={Boolean(preview)}
        title={preview?.title ?? "Document preview"}
        description="Temporary authorized access — this link expires automatically. Views are audit-logged."
        onClose={() => setPreview(null)}
        className="max-w-3xl"
      >
        {preview ? (
          <div className="space-y-3">
            {preview.mimeType === "application/pdf" || preview.url.includes(".pdf") ? (
              <iframe title={preview.title} src={preview.url} className="h-[60vh] w-full rounded-lg border border-border" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.url} alt={preview.title} className="max-h-[60vh] w-full rounded-lg object-contain" />
            )}
            <div className="flex justify-end gap-2">
              <a href={preview.url} download target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-ink hover:border-flyt-purple/40">
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

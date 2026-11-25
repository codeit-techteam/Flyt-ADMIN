"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  documentStatusLabel,
  documentStatusTone,
  pilotDocumentLabel,
} from "@/config/pilot-documents";
import { apiConfig } from "@/config/api";
import { formatDate, formatRelative } from "@/lib/format";
import type { PilotDocumentRecord, PilotIdentitySelfie } from "@/types";
import { CheckCircle2, ExternalLink, FileText, ScanFace, XCircle } from "lucide-react";

function resolveViewUrl(viewPath?: string | null): string | null {
  if (!viewPath) return null;
  if (/^https?:\/\//i.test(viewPath)) return viewPath;
  const origin = apiConfig.socketUrl || apiConfig.baseUrl.replace(/\/api\/v1$/, "");
  return `${origin.replace(/\/$/, "")}${viewPath.startsWith("/") ? viewPath : `/${viewPath}`}`;
}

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
  const incomplete = documents.filter(
    (d) => d.status === "missing" || d.status === "rejected" || d.status === "expired",
  ).length;
  const selfieIssue =
    includeSelfie && selfie
      ? selfie.status === "missing" || selfie.status === "rejected"
      : false;
  const attention = incomplete + (selfieIssue ? 1 : 0);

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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {documents.map((doc) => {
          const viewUrl = resolveViewUrl(doc.viewPath);
          const canReview =
            Boolean(pilotId && doc.id && onReview) &&
            doc.status !== "verified" &&
            doc.status !== "missing";
          return (
            <article
              key={doc.id ?? doc.type}
              className="flex flex-col rounded-xl border border-border bg-ground/60 p-3 transition hover:border-flyt-purple/20"
            >
              <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface">
                <div className="flex flex-col items-center gap-1.5 text-muted">
                  <FileText className="h-7 w-7 opacity-50" strokeWidth={1.5} />
                  <span className="max-w-[90%] truncate px-2 text-center text-[10px]">
                    {doc.fileName ?? "No file"}
                  </span>
                </div>
              </div>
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
                {viewUrl ? (
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-flyt-purple/40"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View file
                  </a>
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
                      Approve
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
          </article>
        ) : null}
      </div>
    </div>
  );
}

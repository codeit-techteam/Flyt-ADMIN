"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { env } from "@/config/env";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  ticketCategoryLabel,
  ticketChannelLabel,
  ticketPriorityLabel,
  ticketPriorityTone,
  ticketStatusLabel,
  ticketStatusTone,
} from "@/lib/status";
import { getDataMode, getTicket, updateTicketStatus } from "@/services/data";
import type { SupportTicket, TicketStatus } from "@/types";
import { ArrowLeft, Clock3, LifeBuoy, MessageSquare, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export default function SupportTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { push } = useToast();
  const live = getDataMode() === "live" && !env.demoMode;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<SupportTicket | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTicket(await getTicket(params.id));
    } catch (err) {
      setTicket(null);
      push(err instanceof Error ? err.message : "Failed to load ticket", "error");
    } finally {
      setLoading(false);
    }
  }, [params.id, push]);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(status: TicketStatus, assignToSelf = false) {
    if (!ticket) return;
    if (!live) {
      setTicket({
        ...ticket,
        status,
        updatedAt: new Date().toISOString(),
        slaMinutesLeft: status === "resolved" ? null : ticket.slaMinutesLeft,
      });
      push(`Ticket marked ${ticketStatusLabel[status]} (demo).`, "success");
      return;
    }
    setBusy(true);
    try {
      const updated = await updateTicketStatus(ticket.id, status, { assignToSelf });
      setTicket(updated);
      push(`Ticket marked ${ticketStatusLabel[updated.status]}.`, "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <EmptyState
        title="Ticket not found"
        description="This support ticket is not available."
        actionLabel="Back to queue"
        onAction={() => router.push("/support")}
      />
    );
  }

  return (
    <div>
      <PageHeader
        title={`#${ticket.id.slice(0, 8)}`}
        description={ticket.subject}
        actions={
          <Link href="/support">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back to queue
            </Button>
          </Link>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone={ticketPriorityTone(ticket.priority)}>
          {ticketPriorityLabel[ticket.priority]}
        </Badge>
        <Badge tone={ticketStatusTone(ticket.status)}>
          {ticketStatusLabel[ticket.status]}
        </Badge>
        <Badge tone="neutral">{ticketCategoryLabel[ticket.category]}</Badge>
        <Badge tone="info">{ticketChannelLabel[ticket.channel]}</Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Ticket details"
            description={
              live
                ? "Live SupportTicket — category/priority/SLA fields are defaults until schema expands."
                : ticket.city
            }
          />
          <CardBody className="space-y-4 text-sm">
            <p className="leading-relaxed text-ink">{ticket.description}</p>
            <div className="grid gap-3 rounded-xl bg-ground/70 p-4 sm:grid-cols-2">
              <Meta label="Requester" value={`${ticket.requesterName} (${ticket.requesterType})`} />
              <Meta
                label="Requester ID"
                value={
                  ticket.requesterId ? (
                    <Link
                      href={`/customers/${ticket.requesterId}`}
                      className="font-semibold text-flyt-purple hover:underline"
                    >
                      {ticket.requesterId}
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
              <Meta label="Tier" value={ticket.requesterTier} />
              <Meta
                label="Linked ride"
                value={
                  ticket.rideId ? (
                    <Link
                      href={`/rides/${ticket.rideId}`}
                      className="font-semibold text-flyt-purple hover:underline"
                    >
                      {ticket.rideId}
                    </Link>
                  ) : (
                    "None"
                  )
                }
              />
              <Meta label="Opened" value={formatDateTime(ticket.createdAt)} />
              <Meta label="Updated" value={formatRelative(ticket.updatedAt)} />
              <Meta label="Agent" value={ticket.agentName ?? "Unassigned"} />
              <Meta
                label="SLA"
                value={
                  ticket.slaMinutesLeft === null
                    ? "Closed"
                    : live
                      ? "Not tracked yet"
                      : `${ticket.slaMinutesLeft} minutes remaining`
                }
              />
            </div>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Actions"
              description={live ? "Updates write to Postgres and audit log." : "Local demo updates only."}
            />
            <CardBody className="flex flex-col gap-2">
              {live ? (
                <Button
                  variant="outline"
                  disabled={busy || Boolean(ticket.agentName)}
                  onClick={() => void setStatus("investigating", true)}
                >
                  <UserPlus className="h-4 w-4" />
                  Assign to me
                </Button>
              ) : null}
              <Button disabled={busy} onClick={() => void setStatus("investigating", true)}>
                <MessageSquare className="h-4 w-4" />
                Start investigating
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void setStatus("awaiting_info")}
              >
                Request more info
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void setStatus("escalated")}
              >
                Escalate
              </Button>
              <Button
                className="bg-success hover:bg-green-700"
                disabled={busy}
                loading={busy}
                onClick={() => void setStatus("resolved")}
              >
                Mark resolved
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Queue context" />
            <CardBody className="space-y-3 text-sm">
              <div className="flex items-center gap-2 rounded-xl bg-flyt-purple-soft/60 px-3 py-2.5 text-flyt-purple">
                <LifeBuoy className="h-4 w-4" />
                <span className="font-semibold">Support desk</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Clock3 className="h-4 w-4" />
                <span>Created {formatRelative(ticket.createdAt)}</span>
              </div>
            </CardBody>
          </Card>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader title="Activity timeline" />
          <CardBody>
            <ol className="relative space-y-0 border-l border-border pl-4">
              {[
                { label: "Ticket created", at: ticket.createdAt, detail: true },
                {
                  label: ticket.agentName ? `Assigned to ${ticket.agentName}` : "Waiting for assignment",
                  at: ticket.createdAt,
                },
                {
                  label: `Current status — ${ticketStatusLabel[ticket.status]}`,
                  at: ticket.updatedAt,
                },
              ].map((event, i) => (
                <li key={i} className="relative pb-4 last:pb-0">
                  <span className="absolute -left-[1.28rem] top-1.5 h-2.5 w-2.5 rounded-full bg-flyt-purple ring-4 ring-surface" />
                  <p className="text-sm font-medium text-ink">{event.label}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(event.at)}
                    {event.detail ? ` · ${ticketChannelLabel[ticket.channel]}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
      <div className="mt-1 font-medium text-ink">{value}</div>
    </div>
  );
}

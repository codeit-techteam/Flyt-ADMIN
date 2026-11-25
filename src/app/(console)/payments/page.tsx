"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInr } from "@/lib/format";
import { paymentStatusLabel, paymentTone } from "@/lib/status";
import { env } from "@/config/env";
import { getDataMode, listTransactions } from "@/services/data";
import {
  getFinanceOverview,
  getPaymentDetail,
  listCashCollections,
  listCommissions,
  listLivePayments,
  listPayouts,
  markPayoutPaid,
  settleCashCollection,
  type CashCollectionRow,
  type CommissionRow,
  type FinanceOverview,
  type PayoutRow,
} from "@/services/finance";
import type { Transaction } from "@/types";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Tab = "overview" | "payments" | "payouts" | "cash" | "commissions";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "payments", label: "Payments" },
  { id: "payouts", label: "Payouts" },
  { id: "cash", label: "Cash collections" },
  { id: "commissions", label: "Commissions" },
];

function pilotLabel(row?: {
  firstName?: string | null;
  lastName?: string | null;
} | null) {
  const name = [row?.firstName, row?.lastName].filter(Boolean).join(" ").trim();
  return name || "—";
}

export default function PaymentsPage() {
  const { push } = useToast();
  const live = getDataMode() === "live" && !env.demoMode;
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [payments, setPayments] = useState<Transaction[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [cash, setCash] = useState<CashCollectionRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);

  const [paymentDetailOpen, setPaymentDetailOpen] = useState(false);
  const [paymentDetail, setPaymentDetail] = useState<Record<string, unknown> | null>(null);
  const [payoutRef, setPayoutRef] = useState("");
  const [payoutConfirmId, setPayoutConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!live) {
        const demo = await listTransactions();
        setPayments(demo);
        setOverview(null);
        setPayouts([]);
        setCash([]);
        setCommissions([]);
        return;
      }
      const [ov, pay, po, cc, com] = await Promise.all([
        getFinanceOverview(),
        listLivePayments(),
        listPayouts(),
        listCashCollections("false"),
        listCommissions(),
      ]);
      setOverview(ov);
      setPayments(pay);
      setPayouts(po);
      setCash(cc);
      setCommissions(com);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load finance data");
    } finally {
      setLoading(false);
    }
  }, [live]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openPayment(id: string) {
    if (!live) return;
    setBusyId(id);
    try {
      const detail = await getPaymentDetail(id);
      setPaymentDetail(detail);
      setPaymentDetailOpen(true);
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to load payment", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmMarkPaid() {
    if (!payoutConfirmId) return;
    setBusyId(payoutConfirmId);
    try {
      await markPayoutPaid(payoutConfirmId, payoutRef.trim() || undefined);
      push("Payout marked paid.", "success");
      setPayoutConfirmId(null);
      setPayoutRef("");
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to mark payout paid", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function settleCash(id: string) {
    setBusyId(id);
    try {
      await settleCashCollection(id);
      push("Cash collection settled.", "success");
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : "Failed to settle cash", "error");
    } finally {
      setBusyId(null);
    }
  }

  const paymentColumns: Column<Transaction>[] = [
    {
      key: "id",
      header: "Payment",
      render: (t) => (
        <button
          type="button"
          className="font-mono text-xs font-semibold text-flyt-purple hover:underline"
          onClick={() => void openPayment(t.id)}
          disabled={busyId === t.id}
        >
          {t.id.slice(0, 8)}…
        </button>
      ),
    },
    { key: "party", header: "Customer", render: (t) => t.partyName },
    {
      key: "ride",
      header: "Ride",
      render: (t) =>
        t.rideId ? (
          <Link href={`/rides/${t.rideId}`} className="font-mono text-xs hover:underline">
            {t.rideId}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      key: "amount",
      header: "Amount",
      render: (t) => <span className="tabular-nums font-medium">{formatInr(t.amountInr)}</span>,
    },
    { key: "method", header: "Method", render: (t) => t.method.toUpperCase() },
    {
      key: "status",
      header: "Status",
      render: (t) => <Badge tone={paymentTone(t.status)}>{paymentStatusLabel[t.status]}</Badge>,
    },
    {
      key: "at",
      header: "Created",
      render: (t) => <span className="text-xs text-muted">{formatDateTime(t.createdAt)}</span>,
    },
  ];

  const payoutColumns: Column<PayoutRow>[] = [
    {
      key: "id",
      header: "Payout",
      render: (p) => <span className="font-mono text-xs">{p.id.slice(0, 8)}…</span>,
    },
    { key: "pilot", header: "Pilot", render: (p) => pilotLabel(p.pilot) },
    {
      key: "amount",
      header: "Amount",
      render: (p) => <span className="tabular-nums font-medium">{formatInr(p.amount)}</span>,
    },
    {
      key: "period",
      header: "Period",
      render: (p) => (
        <span className="text-xs text-muted">
          {formatDateTime(p.periodStart)} → {formatDateTime(p.periodEnd)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge
          tone={
            p.status === "PAID" ? "success" : p.status === "FAILED" || p.status === "CANCELLED" ? "danger" : "warning"
          }
        >
          {p.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (p) =>
        p.status === "PENDING" || p.status === "PROCESSING" ? (
          <Button size="sm" variant="outline" onClick={() => setPayoutConfirmId(p.id)} disabled={!!busyId}>
            Mark paid
          </Button>
        ) : (
          <span className="text-xs text-muted">{p.reference ?? "—"}</span>
        ),
    },
  ];

  const cashColumns: Column<CashCollectionRow>[] = [
    {
      key: "ride",
      header: "Ride",
      render: (c) => (
        <Link href={`/rides/${c.rideId}`} className="font-mono text-xs hover:underline">
          {c.ride?.rideNumber ?? c.rideId.slice(0, 8)}
        </Link>
      ),
    },
    { key: "pilot", header: "Pilot", render: (c) => pilotLabel(c.pilot) },
    {
      key: "collected",
      header: "Collected",
      render: (c) => <span className="tabular-nums">{formatInr(c.amountCollected)}</span>,
    },
    {
      key: "due",
      header: "Commission due",
      render: (c) => <span className="tabular-nums">{formatInr(c.commissionDue)}</span>,
    },
    {
      key: "at",
      header: "Created",
      render: (c) => <span className="text-xs text-muted">{formatDateTime(c.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "",
      render: (c) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void settleCash(c.id)}
          loading={busyId === c.id}
          disabled={!!busyId}
        >
          Settle
        </Button>
      ),
    },
  ];

  const commissionColumns: Column<CommissionRow>[] = [
    {
      key: "ride",
      header: "Ride",
      render: (c) => (
        <Link href={`/rides/${c.rideId}`} className="font-mono text-xs hover:underline">
          {c.ride?.rideNumber ?? c.rideId.slice(0, 8)}
        </Link>
      ),
    },
    { key: "pilot", header: "Pilot", render: (c) => pilotLabel(c.ride?.pilot) },
    {
      key: "fare",
      header: "Fare",
      render: (c) => <span className="tabular-nums">{formatInr(c.fareAmount)}</span>,
    },
    {
      key: "pct",
      header: "Commission %",
      render: (c) => <span className="tabular-nums">{c.commissionPercent}%</span>,
    },
    {
      key: "flyt",
      header: "flyt cut",
      render: (c) => <span className="tabular-nums">{formatInr(c.commissionAmount)}</span>,
    },
    {
      key: "pilotPay",
      header: "Pilot payable",
      render: (c) => <span className="tabular-nums font-medium">{formatInr(c.pilotPayable)}</span>,
    },
    {
      key: "at",
      header: "Created",
      render: (c) => <span className="text-xs text-muted">{formatDateTime(c.createdAt)}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Payments & Finance"
        description={
          live
            ? "Live payments, commissions, pilot payouts, and cash settlement from the ledger."
            : "Demo transactions (set NEXT_PUBLIC_DEMO_MODE=false and API URL for live finance)."
        }
        actions={
          <Button size="sm" variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-semibold transition",
              tab === t.id ? "bg-ink text-white" : "bg-ground text-ink hover:bg-border",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : null}

      {!loading && tab === "overview" ? (
        live && overview ? (
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-4">
            <Metric label="Gross collected" value={formatInr(overview.grossRideValue)} hint={`${overview.collectedPayments} payments`} />
            <Metric label="flyt commission" value={formatInr(overview.flytCommission)} hint={`Fare volume ${formatInr(overview.fareVolume)}`} />
            <Metric label="Pilot earnings" value={formatInr(overview.pilotEarnings)} />
            <Metric label="Pending payouts" value={formatInr(overview.pendingPayoutsAmount)} hint={`${overview.pendingPayoutsCount} open`} />
            <Metric label="Refunds" value={formatInr(overview.refundsAmount)} hint={`${overview.refundsCount} refunds`} />
            <Metric label="Unsettled cash" value={formatInr(overview.unsettledCashAmount)} hint={`${overview.unsettledCashCount} · due ${formatInr(overview.unsettledCashCommissionDue)}`} />
            <Metric label="Cash rides" value={String(overview.cashRides)} />
            <Metric label="Online rides" value={String(overview.onlineRides)} />
            <Metric label="Pending payments" value={String(overview.pendingPayments)} />
            <Metric label="Paid out (range)" value={formatInr(overview.completedPayoutsAmount)} hint={`${overview.completedPayoutsCount} payouts`} />
          </div>
        ) : (
          <Card>
            <CardHeader title="Transactions" />
            <DataTable columns={paymentColumns} rows={payments} />
          </Card>
        )
      ) : null}

      {!loading && tab === "payments" ? (
        payments.length ? (
          <Card>
            <CardHeader title="Ride payments" />
            <DataTable columns={paymentColumns} rows={payments} />
          </Card>
        ) : (
          <EmptyState title="No payments" description="Captured or pending payments will appear here." />
        )
      ) : null}

      {!loading && tab === "payouts" ? (
        payouts.length ? (
          <Card>
            <CardHeader title="Pilot payouts" />
            <DataTable columns={payoutColumns} rows={payouts} />
          </Card>
        ) : (
          <EmptyState title="No payouts" description="Pilot payout batches will appear here." />
        )
      ) : null}

      {!loading && tab === "cash" ? (
        cash.length ? (
          <Card>
            <CardHeader title="Unsettled cash collections" />
            <DataTable columns={cashColumns} rows={cash} />
          </Card>
        ) : (
          <EmptyState title="No unsettled cash" description="Cash rides awaiting pilot settlement will appear here." />
        )
      ) : null}

      {!loading && tab === "commissions" ? (
        commissions.length ? (
          <Card>
            <CardHeader title="Commission ledger" />
            <DataTable columns={commissionColumns} rows={commissions} />
          </Card>
        ) : (
          <EmptyState title="No commissions" description="Completed ride commissions will appear here." />
        )
      ) : null}

      <Dialog
        open={paymentDetailOpen}
        onClose={() => setPaymentDetailOpen(false)}
        title="Payment detail"
        description="Provider signatures are redacted."
      >
        {paymentDetail ? (
          <div className="max-h-[60vh] space-y-2 overflow-auto text-sm">
            <Row label="ID" value={String(paymentDetail.id ?? "")} mono />
            <Row label="Amount" value={formatInr(Number(paymentDetail.amount ?? 0))} />
            <Row label="Status" value={String(paymentDetail.status ?? "")} />
            <Row label="Method" value={String(paymentDetail.method ?? "")} />
            <Row label="Provider order" value={String(paymentDetail.providerOrderId ?? "—")} mono />
            <Row label="Provider payment" value={String(paymentDetail.providerPaymentId ?? "—")} mono />
            {Array.isArray(paymentDetail.refunds) && paymentDetail.refunds.length > 0 ? (
              <div className="pt-2">
                <p className="mb-1 text-xs font-semibold uppercase text-muted">Refunds</p>
                {(paymentDetail.refunds as Array<{ id: string; amount: number; status: string }>).map((r) => (
                  <p key={r.id} className="text-sm">
                    {formatInr(r.amount)} · {r.status}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">No refunds on this payment.</p>
            )}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={!!payoutConfirmId}
        onClose={() => {
          setPayoutConfirmId(null);
          setPayoutRef("");
        }}
        title="Mark payout paid"
        description="Records an audit log. Add a bank/UPI reference if available."
      >
        <div className="space-y-3">
          <Input
            label="Reference (optional)"
            value={payoutRef}
            onChange={(e) => setPayoutRef(e.target.value)}
            placeholder="NEFT / UPI ref"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayoutConfirmId(null)}>
              Cancel
            </Button>
            <Button onClick={() => void confirmMarkPaid()} loading={!!busyId}>
              Confirm paid
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardBody>
        <p className="text-xs text-muted">{label}</p>
        <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </CardBody>
    </Card>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/60 py-1.5">
      <span className="text-muted">{label}</span>
      <span className={cn("text-right", mono && "font-mono text-xs")}>{value || "—"}</span>
    </div>
  );
}

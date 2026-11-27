"use client";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { acceptAdminInvitation, getAdminInvitation } from "@/services/admin-team";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

function AcceptInviteInner() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<{
    email: string;
    fullName: string;
    role: string;
    roleDescription: string | null;
    expiresAt: string;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Missing invitation token.");
      setLoading(false);
      return;
    }
    getAdminInvitation(token)
      .then(setInvite)
      .catch((err) => setError(err instanceof Error ? err.message : "Invalid invitation"))
      .finally(() => setLoading(false));
  }, [token]);

  async function submit() {
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await acceptAdminInvitation(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invitation");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ground p-4">
      <Card className="w-full max-w-md">
        <CardHeader title="Accept admin invitation" />
        <CardBody className="space-y-3">
          {loading ? <p className="text-sm text-muted">Validating invitation…</p> : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {done ? (
            <div className="space-y-3">
              <p className="text-sm text-success">Account activated. You can sign in now.</p>
              <Button onClick={() => router.push("/login")}>Go to login</Button>
            </div>
          ) : invite ? (
            <>
              <p className="text-sm text-muted">
                Welcome, <span className="font-medium text-ink">{invite.fullName}</span>. You were
                invited as <span className="font-medium text-ink">{invite.role.replaceAll("_", " ")}</span>{" "}
                ({invite.email}).
              </p>
              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Input
                label="Confirm password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <Button onClick={() => void submit()} disabled={submitting}>
                {submitting ? "Activating…" : "Activate account"}
              </Button>
            </>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading…</div>}>
      <AcceptInviteInner />
    </Suspense>
  );
}

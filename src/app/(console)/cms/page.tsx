"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { env } from "@/config/env";
import { formatDate, formatInr } from "@/lib/format";
import { getDataMode, listBanners, listPromos } from "@/services/data";
import { createLivePromotion, setPromotionActive } from "@/services/support";
import type { CmsBanner, PromoCode } from "@/types";
import { useCallback, useEffect, useState } from "react";

export default function CmsPage() {
  const { push } = useToast();
  const live = getDataMode() === "live" && !env.demoMode;
  const [banners, setBanners] = useState<CmsBanner[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [open, setOpen] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [placement, setPlacement] = useState("home_hero");
  const [busy, setBusy] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<"percent" | "flat">("percent");
  const [promoValue, setPromoValue] = useState("10");
  const [promoDays, setPromoDays] = useState("30");

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([listBanners(), listPromos()]);
    setBanners(b);
    setPromos(p);
  }, []);

  useEffect(() => {
    void load().catch((err) =>
      push(err instanceof Error ? err.message : "Failed to load CMS", "error"),
    );
  }, [load, push]);

  function createBanner() {
    if (!title.trim()) {
      push("Banner title is required.", "error");
      return;
    }
    const banner: CmsBanner = {
      id: `BN-${String(banners.length + 1).padStart(2, "0")}`,
      title: title.trim(),
      placement: placement as CmsBanner["placement"],
      status: "draft",
      startsAt: new Date().toISOString(),
      endsAt: null,
      imageUrl: null,
    };
    setBanners((prev) => [banner, ...prev]);
    setTitle("");
    setOpen(false);
    push("Banner saved locally as draft. Not published to mobile apps.", "success");
  }

  async function togglePromo(promo: PromoCode) {
    if (!live) {
      push("Connect live API to pause/activate promotions.", "info");
      return;
    }
    setBusy(true);
    try {
      const next = await setPromotionActive(promo.id, promo.status !== "active");
      setPromos((prev) => prev.map((p) => (p.id === next.id ? next : p)));
      push(next.status === "active" ? "Promo activated." : "Promo paused.", "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function createPromo() {
    if (!live) {
      push("Connect live API to create promotions.", "info");
      return;
    }
    const value = Number(promoValue);
    const days = Number(promoDays);
    if (!promoCode.trim() || !Number.isFinite(value) || value < 0) {
      push("Code and discount value are required.", "error");
      return;
    }
    if (!Number.isFinite(days) || days < 1) {
      push("Duration must be at least 1 day.", "error");
      return;
    }
    setBusy(true);
    try {
      const startsAt = new Date();
      const endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
      const created = await createLivePromotion({
        code: promoCode.trim().toUpperCase(),
        discountType: promoType,
        discountValue: value,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      });
      setPromos((prev) => [created, ...prev]);
      setPromoCode("");
      setPromoOpen(false);
      push("Promo code created.", "success");
    } catch (err) {
      push(err instanceof Error ? err.message : "Create failed", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="CMS"
        description={
          live
            ? "Promo codes are live against Promotion. Banners remain local until a CMS banner model ships."
            : "Banners, media, and promo codes. Changes are local demos — not live in rider/Pilot apps."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {live ? (
              <Button size="sm" variant="outline" onClick={() => setPromoOpen(true)}>
                Create promo
              </Button>
            ) : null}
            <Button size="sm" onClick={() => setOpen(true)}>
              Create banner
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Card>
          <CardBody>
            <p className="text-xs text-muted">Live banners</p>
            <p className="mt-1 text-2xl font-bold">{banners.filter((b) => b.status === "live").length}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs text-muted">Draft / scheduled</p>
            <p className="mt-1 text-2xl font-bold">
              {banners.filter((b) => b.status === "draft" || b.status === "scheduled").length}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs text-muted">Active promo codes</p>
            <p className="mt-1 text-2xl font-bold">{promos.filter((p) => p.status === "active").length}</p>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Banner management" description="Local drafts only" />
          <CardBody className="space-y-3">
            {banners.map((banner) => (
              <div key={banner.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{banner.title}</p>
                    <p className="text-xs text-muted">
                      {banner.id} · {banner.placement.replaceAll("_", " ")} · starts{" "}
                      {formatDate(banner.startsAt)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      banner.status === "live"
                        ? "success"
                        : banner.status === "scheduled"
                          ? "info"
                          : "neutral"
                    }
                  >
                    {banner.status}
                  </Badge>
                </div>
                <div className="mt-3 overflow-hidden rounded-md bg-ground">
                  {banner.imageUrl ? (
                    // External CMS preview URLs are not in next/image remotePatterns.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="h-28 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-28 items-center justify-center text-xs text-muted">
                      No image — assign artwork from Media library
                    </div>
                  )}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Offers & promo codes"
              description={live ? "Live Promotion records" : "Demo promos"}
            />
            <CardBody className="space-y-2">
              {promos.length === 0 ? (
                <p className="text-sm text-muted">No promo codes yet.</p>
              ) : (
                promos.map((promo) => (
                  <div
                    key={promo.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-ground px-3 py-2"
                  >
                    <div>
                      <p className="font-mono text-sm font-semibold">{promo.code}</p>
                      <p className="text-xs text-muted">
                        {promo.discountType === "flat"
                          ? `${formatInr(promo.discountValue)} off`
                          : `${promo.discountValue}% off`}{" "}
                        · used {promo.usageCount}
                        {promo.maxUsage ? ` / ${promo.maxUsage}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={promo.status === "active" ? "success" : "warning"}>
                        {promo.status}
                      </Badge>
                      {live && promo.status !== "expired" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void togglePromo(promo)}
                        >
                          {promo.status === "active" ? "Pause" : "Activate"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Media library" />
            <CardBody>
              <p className="text-sm text-muted">
                Upload validation and media storage require a backend. This panel is a structural
                placeholder for future asset management.
              </p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={() => push("Media upload is not connected yet.", "info")}
              >
                Upload media
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Create banner"
        description="Saved locally as draft. Not pushed to customer or Pilot apps."
      >
        <div className="space-y-3">
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select label="Placement" value={placement} onChange={(e) => setPlacement(e.target.value)}>
            <option value="home_hero">Home hero</option>
            <option value="promotions">Promotions</option>
            <option value="pilot_home">Pilot home</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createBanner}>Save draft</Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        title="Create promo code"
        description="Writes a Promotion row. Fare engines must still consume the code at checkout."
      >
        <div className="space-y-3">
          <Input
            label="Code"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="FLYTFIRST"
          />
          <Select
            label="Discount type"
            value={promoType}
            onChange={(e) => setPromoType(e.target.value as "percent" | "flat")}
          >
            <option value="percent">Percent</option>
            <option value="flat">Flat (INR)</option>
          </Select>
          <Input
            label="Value"
            value={promoValue}
            onChange={(e) => setPromoValue(e.target.value)}
            inputMode="decimal"
          />
          <Input
            label="Valid for (days)"
            value={promoDays}
            onChange={(e) => setPromoDays(e.target.value)}
            inputMode="numeric"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPromoOpen(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void createPromo()}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

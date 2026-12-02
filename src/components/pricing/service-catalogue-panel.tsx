"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createServiceCategory,
  createVehicleCategory,
  getServiceCatalogue,
  setServiceCategoryActive,
  type ServiceCatalogue,
} from "@/services/finance";
import { useCallback, useEffect, useState } from "react";

/**
 * Service catalogue (vehicle + service categories). Categories must exist
 * before fares can be priced; a category with no active pricing shows as
 * "Not bookable" and is hidden from chargeable customer quotes.
 */
export function ServiceCataloguePanel({ onChanged }: { onChanged?: () => void }) {
  const [catalogue, setCatalogue] = useState<ServiceCatalogue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vehicle, setVehicle] = useState({ code: "", name: "", capacity: "4" });
  const [service, setService] = useState({ code: "", name: "", vehicleCategoryId: "" });

  const load = useCallback(async () => {
    try {
      setCatalogue(await getServiceCatalogue());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load service catalogue");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Catalogue update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Service catalogue" description="Vehicle & service categories — fares are added below once a category exists" />
      <CardBody>
        {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}
        {!catalogue ? (
          <p className="text-sm text-slate-500">Loading catalogue…</p>
        ) : catalogue.serviceCategories.length === 0 ? (
          <p className="mb-3 text-sm text-amber-700">
            No service categories yet — customer booking is blocked until a category and an approved pricing
            configuration exist. Create a vehicle category, then a service category below.
          </p>
        ) : (
          <ul className="mb-4 divide-y divide-slate-100">
            {catalogue.serviceCategories.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-medium">{c.name}</span>
                <span className="text-slate-500">{c.code}</span>
                <Badge>{c.vehicleCategoryCode}</Badge>
                <span className="text-slate-500">{c.capacity} seats</span>
                {c.bookable ? <Badge>Bookable</Badge> : <Badge>Not bookable — no active pricing</Badge>}
                <Button
                  disabled={busy}
                  onClick={() => void run(() => setServiceCategoryActive(c.id, !c.isActive))}
                >
                  {c.isActive ? "Deactivate" : "Activate"}
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() =>
                createVehicleCategory({
                  code: vehicle.code.trim().toUpperCase(),
                  name: vehicle.name.trim(),
                  capacity: Number(vehicle.capacity),
                }),
              );
            }}
          >
            <p className="text-sm font-medium">New vehicle category</p>
            <Input placeholder="Code e.g. SEDAN" value={vehicle.code} onChange={(e) => setVehicle({ ...vehicle, code: e.target.value })} required />
            <Input placeholder="Name" value={vehicle.name} onChange={(e) => setVehicle({ ...vehicle, name: e.target.value })} required />
            <Input placeholder="Capacity" type="number" min={1} max={20} value={vehicle.capacity} onChange={(e) => setVehicle({ ...vehicle, capacity: e.target.value })} required />
            <Button type="submit" disabled={busy}>Create vehicle category</Button>
          </form>

          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() =>
                createServiceCategory({
                  code: service.code.trim().toUpperCase(),
                  name: service.name.trim(),
                  vehicleCategoryId: service.vehicleCategoryId,
                }),
              );
            }}
          >
            <p className="text-sm font-medium">New service category</p>
            <Input placeholder="Code e.g. CAB_SEDAN" value={service.code} onChange={(e) => setService({ ...service, code: e.target.value })} required />
            <Input placeholder="Name" value={service.name} onChange={(e) => setService({ ...service, name: e.target.value })} required />
            <Select
              value={service.vehicleCategoryId}
              onChange={(e) => setService({ ...service, vehicleCategoryId: e.target.value })}
              required
            >
              <option value="">Select vehicle category…</option>
              {(catalogue?.vehicleCategories ?? []).map((v) => (
                <option key={v.id} value={v.id}>{v.name} ({v.code})</option>
              ))}
            </Select>
            <Button type="submit" disabled={busy}>Create service category</Button>
          </form>
        </div>
      </CardBody>
    </Card>
  );
}

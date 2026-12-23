import { Injectable, computed, inject, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Network } from "@capacitor/network";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { firstValueFrom } from "rxjs";
import { SessionService } from "../auth/session.service";
import { TripDatabase } from "../storage/database";
import { ApiError } from "./native-http";
import type {
  Customer,
  DriverContext,
  EndTrip,
  LocalTrip,
  Page,
  Snapshot,
  StartTrip,
  Summary,
  Trip,
} from "../models/trip";
import { localDay } from "../../shared/utils/trip-time";

const empty = (): Snapshot => ({ customers: [], trips: [] });
const root = "/driver-api";

@Injectable({ providedIn: "root" })
export class TripState {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(SessionService);
  private readonly database = inject(TripDatabase);
  readonly snapshot = signal<Snapshot>(empty());
  readonly online = signal(true);
  readonly summary = signal<Summary | null>(null);
  readonly recent = signal<Trip[]>([]);
  readonly issue = signal("");
  readonly busy = signal(false);
  readonly active = computed(() =>
    this.snapshot().trips.find(
      (trip) =>
        !trip.end &&
        trip.authoritative?.status !== "COMPLETED" &&
        trip.authoritative?.status !== "CANCELLED" &&
        (trip.start || trip.authoritative?.status === "IN_PROGRESS"),
    ),
  );
  readonly pending = computed(
    () =>
      this.snapshot().trips.filter((trip) => trip.state !== "synced").length,
  );
  private sync?: Promise<void>;
  private syncRequested = false;
  private loadedOwner?: string;

  async initializeNetwork() {
    if (!Capacitor.isNativePlatform()) return;
    this.online.set((await Network.getStatus()).connected);
    await Network.addListener("networkStatusChange", ({ connected }) => {
      this.online.set(connected);
      if (connected) void this.refresh().catch(() => undefined);
    });
    await App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) void this.refresh().catch(() => undefined);
    });
  }

  private owner() {
    const id = this.auth.user()?.id;
    if (!id || this.auth.state() !== "ready")
      throw new Error("Sign in to access trips.");
    return id;
  }

  reset() {
    this.loadedOwner = undefined;
    this.snapshot.set(empty());
    this.recent.set([]);
    this.summary.set(null);
  }

  private async save(owner: string, edit: (data: Snapshot) => Snapshot) {
    const data = await this.database.save(owner, edit);
    if (this.auth.user()?.id === owner) this.snapshot.set(data);
  }

  async refresh() {
    if (this.auth.state() !== "ready") return;
    const owner = this.owner();
    if (this.loadedOwner !== owner) {
      const cached = await this.database.read(owner);
      if (this.auth.user()?.id !== owner) return;
      this.loadedOwner = owner;
      this.snapshot.set(cached);
    }
    if (!this.online()) return;
    this.busy.set(true);
    this.issue.set("");
    try {
      await this.synchronize();
      const [context, customers, active, summary, recent] = await Promise.all([
        firstValueFrom(
          this.http.get<DriverContext>(root + "/trips/me/context"),
        ),
        this.loadCustomerCache(),
        firstValueFrom(this.http.get<Trip | null>(root + "/trips/me/active")),
        firstValueFrom(
          this.http.get<Summary>(root + "/trips/me/summary", {
            params: { from: localDay(), to: localDay(), basis: "complete" },
          }),
        ),
        firstValueFrom(
          this.http.get<Page<Trip>>(root + "/trips/me", {
            params: { limit: 5 },
          }),
        ),
      ]);
      await this.save(owner, (data) => {
        const trips = data.trips.filter(
          (trip) =>
            trip.state !== "synced" ||
            trip.end ||
            trip.authoritative?.status === "COMPLETED" ||
            trip.serverId === active?.id,
        );
        if (
          active &&
          !trips.some((trip) => trip.clientId === active.clientTripId)
        ) {
          trips.push({
            clientId: active.clientTripId,
            serverId: active.id,
            tripCode: active.tripId,
            customerName: active.customerNameSnapshot,
            vehicle: active.vehicleNumberSnapshot,
            driver: active.driverNameSnapshot,
            authoritative: active,
            state: "synced",
          });
        }
        return { context, customers, trips };
      });
      if (this.auth.user()?.id === owner) {
        this.summary.set(summary);
        this.recent.set(recent.items);
      }
    } catch (error) {
      this.issue.set(
        error instanceof ApiError && error.code === "ROUTE_NOT_FOUND"
          ? "The transport server does not have the driver trip API. Contact management."
          : error instanceof Error
            ? error.message
            : "Could not load trips.",
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async loadCustomerCache() {
    const choices: Customer[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const chunk: Page<Customer> = await firstValueFrom(
        this.http.get<Page<Customer>>(root + "/customers/selection", {
          params: { limit: 100, ...(cursor ? { cursor } : {}) },
        }),
      );
      choices.push(...chunk.items);
      cursor = chunk.nextCursor;
      if (!cursor) break;
    }
    return choices;
  }

  searchCustomers(search: string) {
    if (!this.online())
      return Promise.resolve(
        this.snapshot().customers.filter((row) =>
          row.companyName.toLowerCase().includes(search.toLowerCase()),
        ),
      );
    return firstValueFrom(
      this.http.get<Page<Customer>>(root + "/customers/selection", {
        params: { limit: 25, ...(search.trim() && { search: search.trim() }) },
      }),
    ).then((page) => page.items);
  }

  async start(
    customer: Customer,
    input: Omit<StartTrip, "clientTripId" | "customerId" | "assignmentId">,
  ) {
    const owner = this.owner();
    const startTime = input.time;
    await this.save(owner, (data) => {
      if (!data.context?.assignment)
        throw new Error("An active vehicle assignment is required.");
      if (
        data.trips.some(
          (trip) =>
            !trip.end &&
            (trip.start || trip.authoritative?.status === "IN_PROGRESS"),
        )
      )
        throw new Error("Complete the active trip first.");
      const start: StartTrip = {
        ...input,
        time: startTime,
        clientTripId: crypto.randomUUID(),
        customerId: customer.id,
        assignmentId: data.context.assignment.id,
      };
      return {
        ...data,
        trips: [
          ...data.trips,
          {
            clientId: start.clientTripId,
            start,
            customerName: customer.companyName,
            driver: data.context.driver.fullName,
            vehicle: data.context.assignment.vehicle.registrationNumber,
            state: "pending",
          },
        ],
      };
    });
    void this.synchronize();
  }

  async end(trip: LocalTrip, input: Omit<EndTrip, "operationId">) {
    const owner = this.owner();
    await this.save(owner, (data) => {
      const row = data.trips.find(
        (record) => record.clientId === trip.clientId,
      );
      const startKm = row?.start?.km ?? row?.authoritative?.startKm;
      const startTime = row?.start?.time ?? row?.authoritative?.startTime;
      if (
        !row ||
        row.end ||
        startKm === undefined ||
        !startTime ||
        input.km < startKm ||
        Date.parse(input.time) < Date.parse(startTime)
      ) {
        throw new Error("Trip cannot be completed with these readings.");
      }
      return {
        ...data,
        trips: data.trips.map((item) =>
          item.clientId === row.clientId
            ? {
                ...item,
                end: { ...input, operationId: crypto.randomUUID() },
                state: item.state === "conflict" ? "conflict" : "pending",
              }
            : item,
        ),
      };
    });
    void this.synchronize();
  }

  synchronize() {
    if (!this.online() || this.auth.state() !== "ready")
      return Promise.resolve();
    this.syncRequested = true;
    this.sync ??= this.drain(this.owner())
      .catch((error: unknown) => {
        this.issue.set(
          error instanceof Error
            ? error.message
            : "Could not synchronize trips.",
        );
      })
      .finally(() => {
        this.sync = undefined;
      });
    return this.sync;
  }

  private async drain(owner: string) {
    while (
      this.syncRequested &&
      this.online() &&
      this.auth.user()?.id === owner
    ) {
      this.syncRequested = false;
      await this.flush(owner);
    }
  }

  private async flush(owner: string) {
    const rows = (await this.database.read(owner)).trips;
    for (const row of rows) {
      if (this.auth.user()?.id !== owner || !this.online()) break;
      if (row.state === "conflict") {
        await this.report(owner, row);
        continue;
      }
      if (row.state !== "pending") continue;
      let stage: "START" | "END" = row.serverId ? "END" : "START";
      try {
        let serverId = row.serverId;
        if (!serverId && row.start) {
          const trip = await firstValueFrom(
            this.http.post<Trip>(root + "/trips/start", row.start, {
              headers: { "Idempotency-Key": row.start.clientTripId },
            }),
          );
          serverId = trip.id;
          await this.replace(owner, row.clientId, (current) => ({
            ...current,
            serverId: trip.id,
            tripCode: trip.tripId,
            authoritative: trip,
            state: current.end ? "pending" : "synced",
          }));
        }
        const current = (await this.database.read(owner)).trips.find(
          (item) => item.clientId === row.clientId,
        );
        if (serverId && current?.end) {
          stage = "END";
          const trip = await firstValueFrom(
            this.http.patch<Trip>(
              root + "/trips/" + serverId + "/end",
              current.end,
              { headers: { "Idempotency-Key": current.end.operationId } },
            ),
          );
          await this.replace(owner, row.clientId, (item) => ({
            ...item,
            authoritative: trip,
            state: "synced",
          }));
        }
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 409 || error.status === 422)
        ) {
          await this.replace(owner, row.clientId, (current) => ({
            ...current,
            state: "conflict",
            conflict: error.message,
            conflictCode: error.code,
            conflictStage: stage,
          }));
          const conflict = (await this.database.read(owner)).trips.find(
            (item) => item.clientId === row.clientId,
          );
          if (conflict) await this.report(owner, conflict);
        } else throw error;
      }
    }
  }

  private async report(owner: string, row: LocalTrip) {
    const version = row.end?.operationId ?? row.clientId;
    if (
      !row.conflictStage ||
      !row.conflictCode ||
      row.reportedVersion === version
    )
      return;
    await firstValueFrom(
      this.http.post(root + "/trips/me/conflicts", {
        clientTripId: row.clientId,
        stage: row.conflictStage,
        reasonCode: row.conflictCode,
        serverTripId: row.serverId,
        start: row.start,
        end: row.end,
      }),
    );
    await this.replace(owner, row.clientId, (item) => ({
      ...item,
      reportedVersion: version,
    }));
  }

  private replace(
    owner: string,
    id: string,
    edit: (row: LocalTrip) => LocalTrip,
  ) {
    return this.save(owner, (data) => ({
      ...data,
      trips: data.trips.map((row) => (row.clientId === id ? edit(row) : row)),
    }));
  }

  history(filters: {
    from: string;
    to: string;
    customerId?: string;
    status?: string;
    cursor?: string;
  }) {
    return firstValueFrom(
      this.http.get<Page<Trip>>(root + "/trips/me", {
        params: {
          limit: 25,
          ...(Object.fromEntries(
            Object.entries(filters).filter(
              ([, value]) => value !== undefined && value !== "",
            ),
          ) as Record<string, string>),
        },
      }),
    );
  }

  detail(id: string) {
    return firstValueFrom(
      this.http.get<Trip>(root + "/trips/" + encodeURIComponent(id)),
    );
  }
}

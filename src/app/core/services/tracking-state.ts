import { Injectable, inject, signal, effect, untracked } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { firstValueFrom } from "rxjs";
import { SessionService } from "../auth/session.service";
import { TripState } from "./trip-state";
import { environment } from "../../../environments/environment";

type Point = {
  pointId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: string;
};
type Batch = { owner: string; clientId: string };
type Credential = { token: string; expiresAt: string };
interface NativeTracking {
  start(options: Batch): Promise<void>;
  stop(): Promise<void>;
  authorize(
    options: Batch & { endpoint: string; token: string },
  ): Promise<void>;
  queuedTrips(options: { owner: string }): Promise<{ ids: string[] }>;
  pending(options: Batch): Promise<{ points: Point[] }>;
  acknowledge(options: Batch & { ids: string[] }): Promise<void>;
}
const native = registerPlugin<NativeTracking>("TripTracking");
const root = "/driver-api/trips/me/";

@Injectable({ providedIn: "root" })
export class TrackingState {
  private readonly auth = inject(SessionService);
  private readonly trips = inject(TripState);
  private readonly http = inject(HttpClient);
  private readonly visible = signal(true);
  readonly recording = signal(false);
  readonly issue = signal("");
  private credential?: Credential & Batch;
  private flight?: Promise<void>;
  private requested = false;

  constructor() {
    if (Capacitor.getPlatform() !== "android") return;
    effect(() => {
      this.auth.state();
      this.auth.user();
      this.trips.active();
      this.trips.online();
      this.visible();
      untracked(() => this.refresh());
    });
    void App.addListener("appStateChange", ({ isActive }) => {
      this.visible.set(isActive);
      if (isActive) this.refresh();
    });
    setInterval(() => {
      if (this.visible()) this.refresh();
    }, 30_000);
  }

  refresh() {
    this.requested = true;
    this.flight ??= this.drain()
      .catch((error: unknown) => {
        this.issue.set(
          error instanceof Error
            ? error.message
            : "GPS tracking could not be synchronized.",
        );
      })
      .finally(() => {
        this.flight = undefined;
        if (this.requested) this.refresh();
      });
  }

  private async drain() {
    while (this.requested) {
      this.requested = false;
      if (this.auth.state() === "starting") continue;
      const owner =
        this.auth.state() === "ready" ? this.auth.user()?.id : undefined;
      const active = this.trips.active();
      // Android requires the first location service start while an activity is visible.
      if (!owner || !active || active.state === "conflict") {
        this.recording.set(false);
        this.credential = undefined;
        await native.stop();
      } else {
        const batch = { owner, clientId: active.clientId };
        try {
          if (this.visible()) {
            await native.start(batch);
            this.recording.set(true);
            this.issue.set("");
          }
          // A trip may finish its start synchronization just after the screen locks.
          if (this.recording() && active.serverId && this.trips.online())
            await this.authorize(batch);
        } catch (error) {
          this.issue.set(
            error instanceof Error
              ? error.message
              : "GPS tracking could not start.",
          );
        }
      }
      if (owner && this.visible() && this.trips.online())
        await this.flush(owner);
    }
  }

  private async authorize(batch: Batch) {
    const cached = this.credential;
    if (
      !cached ||
      cached.owner !== batch.owner ||
      cached.clientId !== batch.clientId ||
      Date.parse(cached.expiresAt) <= Date.now()
    ) {
      const credential = await firstValueFrom(
        this.http.post<Credential>(
          root + batch.clientId + "/tracking-token",
          {},
        ),
      );
      this.credential = { ...batch, ...credential };
    }
    if (
      this.auth.user()?.id !== batch.owner ||
      this.trips.active()?.clientId !== batch.clientId
    )
      return;
    await native.authorize({
      ...batch,
      endpoint:
        environment.apiBaseUrl.replace(/\/$/, "") +
        "/tracking/" +
        batch.clientId +
        "/points",
      token: this.credential!.token,
    });
  }

  private async flush(owner: string) {
    for (const clientId of (await native.queuedTrips({ owner })).ids) {
      if (this.auth.user()?.id !== owner || !this.trips.online()) return;
      const batch = { owner, clientId };
      // The normal bearer API can replay completed trips, including after an offline start/end.
      for (;;) {
        const { points } = await native.pending(batch);
        if (
          !points.length ||
          this.auth.user()?.id !== owner ||
          !this.trips.online()
        )
          break;
        try {
          const result = await firstValueFrom(
            this.http.post<{ acceptedIds: string[]; discardedIds: string[] }>(
              root + clientId + "/points",
              { points },
            ),
          );
          const ids = [...result.acceptedIds, ...result.discardedIds];
          if (!ids.length) break;
          await native.acknowledge({ ...batch, ids });
        } catch {
          // Unsynced trip starts and temporary network or authentication failures keep their samples.
          break;
        }
      }
    }
  }
}

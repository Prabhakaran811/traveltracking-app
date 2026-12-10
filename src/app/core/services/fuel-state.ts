import { Injectable, inject, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { SessionService } from "../auth/session.service";
import { TripDatabase } from "../storage/database";
import { TripState } from "./trip-state";
import { ApiError } from "./native-http";
import type {
  CreateFuel,
  FuelDraft,
  FuelEntry,
  FuelReceipt,
} from "../models/fuel";
import type { Page } from "../models/trip";
import { environment } from "../../../environments/environment";
import { replayFuelDraft } from "../../shared/utils/fuel-replay";

const root = "/driver-api/fuel-entries";
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Fuel synchronization failed.";
const dataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Receipt could not be read."));
    reader.onerror = () => reject(new Error("Receipt could not be read."));
    reader.readAsDataURL(file);
  });

@Injectable({ providedIn: "root" })
export class FuelState {
  private readonly auth = inject(SessionService);
  private readonly db = inject(TripDatabase);
  private readonly http = inject(HttpClient);
  private readonly trips = inject(TripState);
  readonly drafts = signal<FuelDraft[]>([]);
  readonly syncing = signal(false);
  readonly progress = signal<number | null>(null);
  private flight?: Promise<void>;
  private requested = false;

  clear() {
    this.drafts.set([]);
  }
  private owner() {
    const owner = this.auth.user()?.id;
    if (!owner || this.auth.state() !== "ready")
      throw new Error("Sign in to manage fuel entries.");
    return owner;
  }
  private current(owner: string) {
    return this.auth.user()?.id === owner && this.auth.state() === "ready";
  }
  private async read(owner: string) {
    const drafts = await this.db.readFuel(owner);
    if (this.current(owner)) this.drafts.set(drafts);
    return drafts;
  }
  private async persist(owner: string, draft: FuelDraft) {
    await this.db.saveFuel(owner, draft);
    await this.read(owner);
  }
  async add(input: Omit<CreateFuel, "clientId">, photo?: Blob) {
    const id = crypto.randomUUID();
    await this.queue(
      {
        id,
        create: { ...input, clientId: id, expectsReceipt: Boolean(photo) },
      },
      photo,
    );
  }
  async replaceReceipt(serverId: string, photo: Blob) {
    await this.queue({ id: crypto.randomUUID(), serverId }, photo);
  }
  private async queue(draft: FuelDraft, photo?: Blob) {
    const owner = this.owner();
    if (photo) {
      draft.receiptPath = "fuel-receipts/" + owner + "/" + draft.id + ".jpg";
      await Filesystem.writeFile({
        path: draft.receiptPath,
        directory: Directory.Data,
        recursive: true,
        data: (await dataUrl(photo)).split(",")[1] ?? "",
      });
    }
    try {
      await this.persist(owner, draft);
    } catch (error) {
      // A database commit can succeed before refresh fails. Preserve the file for recovery.
      throw new Error(
        "Could not confirm the local fuel save. Reopen Fuel and check the pending list.",
        { cause: error },
      );
    }
    void this.sync().catch(() => undefined);
  }
  history(cursor?: string) {
    return firstValueFrom(
      this.http.get<Page<FuelEntry>>(root + "/me", {
        params: { limit: 20, ...(cursor && { cursor }) },
      }),
    );
  }
  detail(id: string) {
    return firstValueFrom(this.http.get<FuelEntry>(root + "/" + id));
  }
  receipt(id: string) {
    return firstValueFrom(
      this.http.get<FuelReceipt>(root + "/" + id + "/receipt"),
    );
  }

  sync() {
    if (this.auth.state() !== "ready") return Promise.resolve();
    this.requested = true;
    this.flight ??= this.drain().finally(() => {
      this.flight = undefined;
      if (this.requested) void this.sync().catch(() => undefined);
    });
    return this.flight;
  }
  private async drain() {
    this.syncing.set(true);
    try {
      while (this.requested && this.auth.state() === "ready") {
        this.requested = false;
        const owner = this.owner();
        const rows = await this.read(owner);
        if (!this.trips.online()) continue;
        for (const row of rows) {
          if (!this.current(owner) || !this.trips.online()) break;
          if (row.conflict) continue;
          if (row.correction) {
            await this.persist(owner, {
              ...row,
              conflict: true,
              issue:
                "This saved edit predates the current fuel workflow. Contact management.",
            });
            continue;
          }
          try {
            await replayFuelDraft(row, {
              create: async (input) =>
                (await firstValueFrom(this.http.post<FuelEntry>(root, input)))
                  .id,
              upload: (id, path) => this.upload(owner, id, path),
              save: (draft) => this.persist(owner, draft),
              removePhoto: async (path) => {
                await Filesystem.deleteFile({
                  path,
                  directory: Directory.Data,
                }).catch(() => undefined);
              },
              finish: async (id) => {
                await this.db.deleteFuel(owner, id);
                await this.read(owner);
              },
            });
          } catch (error) {
            row.issue = message(error);
            row.conflict =
              error instanceof ApiError &&
              [
                "ASSIGNMENT_CHANGED",
                "IDEMPOTENCY_CONFLICT",
                "RECEIPT_SUPERSEDED",
                "VALIDATION_ERROR",
              ].includes(error.code);
            await this.persist(owner, row);
            if (
              error instanceof ApiError &&
              [0, 401, 429, 503, 507].includes(error.status)
            )
              break;
          } finally {
            this.progress.set(null);
          }
        }
      }
    } finally {
      this.syncing.set(false);
    }
  }

  private async upload(owner: string, id: string, path: string) {
    const data = (
      await Filesystem.readFile({ path, directory: Directory.Data })
    ).data;
    const file =
      typeof data === "string"
        ? await (await fetch("data:image/jpeg;base64," + data)).blob()
        : data;
    const send = async (token: string) => {
      if (!this.current(owner))
        throw new Error(
          "Sign in as the original driver to upload the receipt.",
        );
      return this.sendReceipt(id, file, token);
    };
    const token = this.auth.token() ?? (await this.auth.refresh());
    try {
      await send(token);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.status !== 401 ||
        !this.current(owner)
      )
        throw error;
      await send(
        this.auth.token() !== token && this.auth.token()
          ? this.auth.token()!
          : await this.auth.refresh(),
      );
    }
  }
  private sendReceipt(id: string, file: Blob, token: string) {
    return new Promise<void>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open(
        "POST",
        environment.apiBaseUrl + "/fuel-entries/" + id + "/receipt",
      );
      request.setRequestHeader("Authorization", "Bearer " + token);
      request.responseType = "json";
      request.timeout = 40_000;
      request.upload.onprogress = (event) =>
        this.progress.set(
          event.lengthComputable
            ? Math.round((event.loaded * 100) / event.total)
            : null,
        );
      request.onload = () => {
        if (
          request.status < 300 &&
          request.response?.data?.status === "ATTACHED"
        )
          resolve();
        else
          reject(
            new ApiError(
              request.status,
              request.response?.errorCode ?? "UPLOAD_FAILED",
              request.response?.message ?? "Receipt upload failed.",
            ),
          );
      };
      request.onerror = request.ontimeout = () =>
        reject(
          new ApiError(
            0,
            "OFFLINE",
            "Receipt upload could not reach the server.",
          ),
        );
      const body = new FormData();
      body.append("file", file, "fuel-receipt.jpg");
      this.progress.set(0);
      request.send(body);
    });
  }
}

import { Component, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { FuelState } from "../../core/services/fuel-state";
import { TripState } from "../../core/services/trip-state";
import { LocationService } from "../../core/services/location.service";
import {
  fuelTypes,
  type FuelDetails,
  type FuelEntry,
} from "../../core/models/fuel";
import type { LocationPoint } from "../../core/models/trip";
import { compressReceipt } from "../../shared/utils/receipt-image";
import { formatTime } from "../../shared/utils/trip-time";

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `<main class="screen">
    <p class="eyebrow">DRIVER WORKSPACE</p>
    <h1>Fuel</h1>
    @if (issue()) {
      <p class="notice" role="alert">{{ issue() }}</p>
    }
    @if (notice()) {
      <p class="notice" role="status">{{ notice() }}</p>
    }
    @if (state.progress() !== null) {
      <label
        >Receipt upload {{ state.progress() }}%
        <progress max="100" [value]="state.progress() ?? 0"></progress>
      </label>
    }
    @if (editing()) {
      <section class="glass">
        <h2>Add fuel entry</h2>
        @if (trips.snapshot().context; as context) {
          <p>
            {{ context.driver.fullName }} ·
            {{
              context.assignment?.vehicle?.registrationNumber ??
                "No assigned cab"
            }}
          </p>
          <p class="muted">
            {{ context.vendor.vendorName }} {{ context.manager?.name ?? "" }} ·
            {{ date(openedAt()) }}
          </p>
        }
        <form [formGroup]="form" (ngSubmit)="submit()">
          <label
            >Fuel type
            <select formControlName="fuelType">
              @for (type of types; track type) {
                <option [value]="type">{{ type }}</option>
              }
            </select></label
          >
          <label
            >Odometer (km)
            <input type="number" min="0" step="0.1" formControlName="odometer"
          /></label>
          <div class="fuel-grid">
            <label
              >Quantity (L)
              <input
                type="number"
                min="0.001"
                step="0.001"
                formControlName="litres"
            /></label>
            <label
              >Price per litre (₹)
              <input
                type="number"
                min="0.01"
                step="0.01"
                formControlName="price"
            /></label>
          </div>
          <label
            >Tank fill
            <select formControlName="fill">
              <option value="partial">Partial fill</option>
              <option value="full">Full tank</option>
            </select></label
          >
          <button
            type="button"
            class="secondary"
            [disabled]="locating()"
            (click)="captureLocation()"
          >
            {{ gps() ? "Update GPS" : "Capture GPS" }}
          </button>
          @if (gps(); as point) {
            <p>GPS captured · accuracy {{ point.accuracy.toFixed(0) }} m</p>
          }
          <label
            >Remarks
            <textarea formControlName="remarks" maxlength="1000"></textarea>
          </label>
          <strong>Estimated total {{ money(estimated()) }}</strong>
          <div class="fuel-actions">
            <button
              type="button"
              class="secondary"
              (click)="choose(true)"
              [disabled]="picking()"
            >
              Take photo
            </button>
            <button
              type="button"
              class="secondary"
              (click)="choose(false)"
              [disabled]="picking()"
            >
              Choose from gallery
            </button>
          </div>
          @if (preview(); as src) {
            <img
              class="fuel-receipt"
              [src]="src"
              alt="Receipt before submission"
            />
            <p>{{ photoKb() }} KB</p>
            <button type="button" class="secondary" (click)="clearPhoto()">
              Remove photo
            </button>
          }
          <div class="fuel-actions">
            <button
              type="submit"
              class="primary"
              [disabled]="saving() || picking() || form.invalid"
            >
              Save fuel entry
            </button>
            <button type="button" class="secondary" (click)="closeForm()">
              Cancel
            </button>
          </div>
        </form>
      </section>
    } @else {
      <section class="glass">
        <div class="fuel-actions">
          <button
            class="primary"
            [disabled]="!trips.snapshot().context?.assignment"
            (click)="openForm()"
          >
            Add fuel entry
          </button>
          <button
            class="secondary"
            [disabled]="state.syncing()"
            (click)="refresh()"
          >
            Retry synchronization
          </button>
        </div>
        @if (!trips.snapshot().context?.assignment) {
          <p>
            An assigned vehicle is required. Contact management if you need one.
          </p>
        }
        <p>{{ state.drafts().length }} waiting for synchronization</p>
        @for (draft of state.drafts(); track draft.id) {
          <p class="notice">
            {{ draft.create?.stationName ?? "Fuel update" }} ·
            {{
              draft.conflict
                ? "Needs management review"
                : draft.receiptPath && draft.serverId
                  ? "Receipt awaiting upload"
                  : "Queued for sync"
            }}
            @if (draft.create; as pending) {
              · {{ date(pending.fueledAt) }} · {{ pending.quantityMl / 1000 }} L
              · {{ money((pending.quantityMl * pending.pricePaise) / 1000) }}
            }
            @if (draft.issue) {
              · {{ draft.issue }}
            }
          </p>
        }
      </section>
      @if (selected(); as entry) {
        <section class="glass">
          <h2>Fuel entry details</h2>
          <p>{{ entry.fuelEntryId }} · {{ date(entry.fueledAt) }}</p>
          <p>
            {{ entry.driverName }} · {{ entry.vehicleNumber }} ·
            {{ entry.vendorName }} {{ entry.managerName ?? "" }}
          </p>
          @if (entry.stationName || entry.stationAddress) {
            <p>{{ entry.stationName }} {{ entry.stationAddress }}</p>
          }
          <p>{{ entry.odometer }} km</p>
          <p>
            {{ entry.fuelType }} · {{ entry.quantityMl / 1000 }} L at
            {{ money(entry.pricePaise) }} ·
            {{ entry.fullTank ? "Full tank" : "Partial fill" }}
          </p>
          <p>{{ money(entry.totalPaise) }}</p>
          @if (entry.paymentMethod) {
            <p>Payment method · {{ entry.paymentMethod }}</p>
          }
          @if (entry.paidBy) {
            <p>Paid by · {{ entry.paidBy }}</p>
          }
          @if (entry.receiptNumber) {
            <p>Receipt {{ entry.receiptNumber }}</p>
          }
          @if (entry.remarks) {
            <p>{{ entry.remarks }}</p>
          }
          @if (entry.receiptStatus === "ATTACHED") {
            <button class="secondary" (click)="openReceipt(entry.id)">
              View receipt
            </button>
          }
          @if (receiptUrl(); as src) {
            <img
              class="fuel-receipt"
              [src]="src"
              alt="Fuel receipt"
              referrerpolicy="no-referrer"
              (error)="receiptError()"
            />
          }
          <div class="fuel-actions">
            <button
              class="secondary"
              [disabled]="picking()"
              (click)="choose(true)"
            >
              Take replacement photo
            </button>
            <button
              class="secondary"
              [disabled]="picking()"
              (click)="choose(false)"
            >
              Choose replacement
            </button>
          </div>
          @if (preview(); as src) {
            <img
              class="fuel-receipt"
              [src]="src"
              alt="Replacement before submission"
            />
            <p>{{ photoKb() }} KB</p>
            <button
              class="primary"
              [disabled]="saving()"
              (click)="saveReplacement(entry.id)"
            >
              Save receipt
            </button>
            <button class="secondary" (click)="clearPhoto()">
              Remove photo
            </button>
          }
          <button class="secondary" (click)="closeDetail()">
            Close details
          </button>
        </section>
      }
      <section class="glass">
        <h2>Fuel history</h2>
        @for (entry of history(); track entry.id) {
          <button
            class="secondary fuel-history-item"
            (click)="openDetail(entry)"
          >
            {{ entry.vehicleNumber }} ·
            {{ entry.stationName || entry.fuelType }} ·
            {{ money(entry.totalPaise) }}
          </button>
        } @empty {
          <p>No fuel entries to display.</p>
        }
        @if (cursor()) {
          <button
            class="secondary"
            [disabled]="loading()"
            (click)="refresh(true)"
          >
            Load more
          </button>
        }
      </section>
    }
  </main>`,
  styles: [
    `
      form {
        display: grid;
        gap: 0.8rem;
      }
      .fuel-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
      }
      .fuel-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        margin-block: 0.65rem;
      }
      .fuel-receipt {
        display: block;
        max-width: 100%;
        max-height: 75vh;
        object-fit: contain;
        margin-block: 0.75rem;
      }
      .fuel-history-item {
        display: block;
        width: 100%;
        text-align: left;
        margin-bottom: 0.5rem;
      }
      progress {
        width: 100%;
      }
    `,
  ],
})
export class FuelPage {
  readonly state = inject(FuelState);
  readonly trips = inject(TripState);
  private readonly location = inject(LocationService);
  private readonly builder = inject(FormBuilder).nonNullable;
  private readonly destroy = inject(DestroyRef);
  readonly types = fuelTypes;
  readonly date = formatTime;
  readonly history = signal<FuelEntry[]>([]);
  readonly cursor = signal<string | null>(null);
  readonly editing = signal(false);
  readonly selected = signal<FuelEntry | null>(null);
  readonly openedAt = signal("");
  readonly issue = signal("");
  readonly notice = signal("");
  readonly preview = signal("");
  readonly receiptUrl = signal("");
  readonly photoKb = signal(0);
  readonly gps = signal<LocationPoint | undefined>(undefined);
  readonly loading = signal(false);
  readonly locating = signal(false);
  readonly picking = signal(false);
  readonly saving = signal(false);
  private photo?: Blob;
  readonly form = this.builder.group({
    fuelType: this.builder.control<FuelDetails["fuelType"]>("DIESEL"),
    odometer: this.builder.control<number | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(10_000_000),
    ]),
    litres: this.builder.control<number | null>(null, [
      Validators.required,
      Validators.min(0.001),
      Validators.max(1000),
    ]),
    price: this.builder.control<number | null>(null, [
      Validators.required,
      Validators.min(0.01),
      Validators.max(10000),
    ]),
    fill: "partial",
    remarks: "",
  });
  readonly estimated = signal(0);

  constructor() {
    this.destroy.onDestroy(() => this.clearPhoto());
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(({ litres, price }) =>
        this.estimated.set(
          Math.round(
            (Math.round((litres ?? 0) * 1000) *
              Math.round((price ?? 0) * 100)) /
              1000,
          ),
        ),
      );
    void this.refresh();
  }

  money(paise: number) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(paise / 100);
  }
  private error(error: unknown) {
    this.issue.set(
      error instanceof Error
        ? error.message
        : "Could not complete the fuel operation.",
    );
  }
  async refresh(more = false) {
    if (this.loading()) return;
    this.loading.set(true);
    this.issue.set("");
    try {
      if (!more) await this.state.sync();
      if (!this.trips.online()) return;
      const page = await this.state.history(
        more ? (this.cursor() ?? undefined) : undefined,
      );
      this.history.set(more ? [...this.history(), ...page.items] : page.items);
      this.cursor.set(page.nextCursor);
    } catch (error) {
      this.error(error);
    } finally {
      this.loading.set(false);
    }
  }
  async openDetail(entry: FuelEntry) {
    this.closeDetail();
    this.selected.set(entry);
    if (this.trips.online()) {
      try {
        const current = await this.state.detail(entry.id);
        if (this.selected()?.id === entry.id) this.selected.set(current);
      } catch (error) {
        this.error(error);
      }
    }
  }
  closeDetail() {
    this.selected.set(null);
    this.receiptUrl.set("");
    this.clearPhoto();
  }
  openForm() {
    this.closeDetail();
    this.issue.set("");
    this.notice.set("");
    this.gps.set(undefined);
    this.openedAt.set(new Date().toISOString());
    this.form.reset();
    this.editing.set(true);
    void this.captureLocation();
  }
  closeForm() {
    this.editing.set(false);
    this.clearPhoto();
  }
  async captureLocation() {
    if (this.locating()) return;
    this.locating.set(true);
    this.issue.set("");
    try {
      const point = await this.location.capture();
      if (!this.editing()) return;
      this.gps.set(point);
    } catch (error) {
      this.error(error);
    } finally {
      this.locating.set(false);
    }
  }
  async choose(useCamera: boolean) {
    if (this.picking()) return;
    this.picking.set(true);
    this.issue.set("");
    try {
      const result = await Camera.getPhoto({
        source: useCamera ? CameraSource.Camera : CameraSource.Photos,
        resultType: CameraResultType.Uri,
        quality: 90,
        width: 2048,
        height: 2048,
        correctOrientation: true,
      });
      if (!result.webPath)
        throw new Error("The camera did not return a receipt image.");
      const response = await fetch(result.webPath);
      if (!response.ok) throw new Error("Could not read the receipt image.");
      const photo = await compressReceipt(await response.blob());
      this.clearPhoto();
      this.photo = photo;
      this.preview.set(URL.createObjectURL(photo));
      this.photoKb.set(Math.round(photo.size / 1024));
    } catch (error) {
      this.error(error);
    } finally {
      this.picking.set(false);
    }
  }
  clearPhoto() {
    if (this.preview()) URL.revokeObjectURL(this.preview());
    this.preview.set("");
    this.photo = undefined;
    this.photoKb.set(0);
  }
  async openReceipt(id: string) {
    this.issue.set("");
    try {
      this.receiptUrl.set((await this.state.receipt(id)).url);
    } catch (error) {
      this.error(error);
    }
  }
  receiptError() {
    this.receiptUrl.set("");
    this.issue.set(
      "The receipt link expired or could not load. Tap View receipt to get a new link.",
    );
  }
  async saveReplacement(id: string) {
    if (this.saving() || !this.photo) return;
    this.saving.set(true);
    try {
      await this.state.replaceReceipt(id, this.photo);
      this.clearPhoto();
      this.notice.set("Receipt saved on this device for synchronization.");
      void this.refresh();
    } catch (error) {
      this.error(error);
    } finally {
      this.saving.set(false);
    }
  }
  async submit() {
    if (this.saving() || this.form.invalid) return;
    const values = this.form.getRawValue();
    const assignment = this.trips.snapshot().context?.assignment;
    if (!assignment)
      return this.error(new Error("An active vehicle assignment is required."));
    const point = this.gps();
    const details: FuelDetails = {
      fuelType: values.fuelType,
      odometer: values.odometer ?? 0,
      quantityMl: Math.round((values.litres ?? 0) * 1000),
      pricePaise: Math.round((values.price ?? 0) * 100),
      fullTank: values.fill === "full",
      remarks: values.remarks.trim() || undefined,
      ...(point && {
        gps: {
          latitude: point.latitude,
          longitude: point.longitude,
          accuracy: point.accuracy,
        },
      }),
    };
    this.saving.set(true);
    try {
      await this.state.add(
        {
          ...details,
          assignmentId: assignment.id,
          fueledAt: new Date().toISOString(),
        },
        this.photo,
      );
      this.closeForm();
      this.closeDetail();
      this.notice.set("Fuel entry saved on this device for synchronization.");
      void this.refresh();
    } catch (error) {
      this.error(error);
    } finally {
      this.saving.set(false);
    }
  }
}

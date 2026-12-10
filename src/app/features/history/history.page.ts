import { LanguageService } from "../../core/services/language.service";
import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import type { Trip } from "../../core/models/trip";
import { TripState } from "../../core/services/trip-state";
import {
  durationLabel,
  formatTime,
  historyStart,
  localDay,
} from "../../shared/utils/trip-time";

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: ` <main class="screen">
    <p class="eyebrow">TRIP RECORDS</p>
    <h1>{{ lang.text("Trip history") }}</h1>
    <div class="segments">
      <button (click)="period('day')">{{ lang.text("Today") }}</button
      ><button (click)="period('week')">{{ lang.text("This week") }}</button
      ><button (click)="period('month')">{{ lang.text("This month") }}</button>
    </div>
    <form class="glass form" [formGroup]="filters" (ngSubmit)="load()">
      <div class="stats">
        <label
          >{{ lang.text("From")
          }}<input type="date" formControlName="from" /></label
        ><label
          >{{ lang.text("To") }}<input type="date" formControlName="to"
        /></label>
      </div>
      <label
        >{{ lang.text("Customer")
        }}<select formControlName="customerId">
          <option value="">All customers</option>
          @for (customer of state.snapshot().customers; track customer.id) {
            <option [value]="customer.id">{{ customer.companyName }}</option>
          }
        </select></label
      >
      <label
        >{{ lang.text("Status")
        }}<select formControlName="status">
          <option value="">All statuses</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select></label
      >
      <button class="secondary" type="submit" [disabled]="busy()">
        {{ lang.text("Apply filters") }}
      </button>
    </form>
    @if (error()) {
      <p class="notice" role="status">{{ error() }}</p>
    }
    @if (state.pending()) {
      <section class="glass">
        <div class="inline">
          <h2>Saved on this device</h2>
          <button
            class="link"
            [disabled]="!state.online()"
            (click)="state.refresh()"
          >
            {{ lang.text("Sync") }}
          </button>
        </div>
        @for (row of state.snapshot().trips; track row.clientId) {
          @if (row.state !== "synced") {
            <a
              [routerLink]="['/history', 'local-' + row.clientId]"
              class="record"
              ><span
                ><strong>{{ row.customerName }}</strong
                ><small>{{
                  row.conflict ?? "Needs synchronization"
                }}</small></span
              ><span>{{
                row.state === "conflict" ? "Review" : "Pending"
              }}</span></a
            >
          }
        }
      </section>
    }
    <section class="glass">
      <h2>Synchronized trips</h2>
      @for (row of rows(); track row.id) {
        <a class="record" [routerLink]="['/history', row.id]"
          ><span
            ><strong>{{ row.customerNameSnapshot }}</strong
            ><small
              >{{ row.vehicleNumberSnapshot }} ·
              {{ format(row.startTime) }}</small
            ></span
          ><span>{{ row.totalKm ?? "—" }} km</span></a
        >
      } @empty {
        <p class="muted">
          {{ busy() ? "Loading trips…" : "No matching trips." }}
        </p>
      }
      @if (cursor()) {
        <button
          class="secondary"
          type="button"
          [disabled]="busy()"
          (click)="load(true)"
        >
          Load more
        </button>
      }
    </section>
  </main>`,
})
export class HistoryPage {
  readonly lang = inject(LanguageService);
  readonly state = inject(TripState);
  readonly format = formatTime;
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly filters = this.fb.group({
    from: localDay(),
    to: localDay(),
    customerId: "",
    status: "",
  });
  readonly rows = signal<Trip[]>([]);
  readonly cursor = signal<string | null>(null);
  readonly error = signal("");
  readonly busy = signal(false);
  constructor() {
    void this.load();
  }
  period(period: "day" | "week" | "month") {
    this.filters.patchValue({ from: historyStart(period), to: localDay() });
    void this.load();
  }
  async load(more = false) {
    if (this.busy()) return;
    if (
      this.filters.value.from &&
      this.filters.value.to &&
      this.filters.value.from > this.filters.value.to
    ) {
      this.error.set("Choose a valid date range.");
      return;
    }
    this.busy.set(true);
    this.error.set("");
    try {
      const page = await this.state.history({
        ...this.filters.getRawValue(),
        cursor: more ? (this.cursor() ?? undefined) : undefined,
      });
      this.rows.set(more ? [...this.rows(), ...page.items] : page.items);
      this.cursor.set(page.nextCursor);
    } catch {
      this.error.set(
        "Could not load synchronized history. Local records remain available below.",
      );
    } finally {
      this.busy.set(false);
    }
  }
}

@Component({
  standalone: true,
  imports: [RouterLink],
  template: ` <main class="screen">
    <a class="link" routerLink="/history">Back to history</a>
    <h1>Digital trip sheet</h1>
    @if (row(); as trip) {
      <section class="glass">
        <p class="eyebrow">{{ trip.tripId }} · {{ trip.status }}</p>
        <h2>{{ trip.customerNameSnapshot }}</h2>
        <dl>
          <dt>Driver</dt>
          <dd>{{ trip.driverNameSnapshot }}</dd>
          <dt>Vehicle</dt>
          <dd>{{ trip.vehicleNumberSnapshot }}</dd>
          <dt>Type</dt>
          <dd>{{ trip.tripType ?? "—" }}</dd>
          <dt>Started</dt>
          <dd>{{ format(trip.startTime) }}</dd>
          <dt>Ended</dt>
          <dd>{{ format(trip.endTime) }}</dd>
          <dt>Odometer</dt>
          <dd>{{ trip.startKm }} → {{ trip.endKm ?? "—" }} km</dd>
          <dt>Distance</dt>
          <dd>{{ trip.totalKm ?? "—" }} km</dd>
          <dt>Duration</dt>
          <dd>
            {{
              trip.durationSeconds === undefined
                ? "—"
                : duration(trip.durationSeconds)
            }}
          </dd>
          <dt>Start address</dt>
          <dd>{{ trip.startAddress ?? "Unavailable" }}</dd>
          <dt>End address</dt>
          <dd>{{ trip.endAddress ?? "Unavailable" }}</dd>
          <dt>Remarks</dt>
          <dd>{{ trip.remarks ?? trip.startRemarks ?? "—" }}</dd>
        </dl>
      </section>
    } @else if (local(); as trip) {
      <section class="glass">
        <p class="eyebrow">{{ trip.state }}</p>
        <h2>{{ trip.customerName }}</h2>
        <p>{{ trip.vehicle }} · {{ trip.driver }}</p>
        <p>{{ format(trip.start?.time) }} → {{ format(trip.end?.time) }}</p>
        <p>{{ trip.start?.km ?? "—" }} → {{ trip.end?.km ?? "—" }} km</p>
        <p>{{ trip.conflict ?? "Waiting for synchronization" }}</p>
      </section>
    } @else {
      <p class="notice">{{ error() || "Loading trip…" }}</p>
    }
  </main>`,
})
export class TripSheetPage {
  readonly lang = inject(LanguageService);
  private readonly state = inject(TripState);
  readonly row = signal<Trip | undefined>(undefined);
  readonly error = signal("");
  readonly format = formatTime;
  readonly duration = durationLabel;
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id") ?? "";
  readonly local = () =>
    this.state
      .snapshot()
      .trips.find((trip) => "local-" + trip.clientId === this.id);
  constructor() {
    if (!this.id.startsWith("local-"))
      void this.state
        .detail(this.id)
        .then((trip) => this.row.set(trip))
        .catch(() => this.error.set("Could not load this trip."));
    else if (!this.local()) this.error.set("Local trip not found.");
  }
}

import { LanguageService } from "../../core/services/language.service";
import { Component, DestroyRef, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { IonModal } from "@ionic/angular/standalone";
import {
  debounceTime,
  distinctUntilChanged,
  from,
  interval,
  of,
  switchMap,
  catchError,
} from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import type {
  Customer,
  LocalTrip,
  LocationPoint,
  TripType,
} from "../../core/models/trip";
import { TripState } from "../../core/services/trip-state";
import { TrackingState } from "../../core/services/tracking-state";
import { LocationService } from "../../core/services/location.service";
import {
  durationLabel,
  elapsed,
  formatTime,
  tripDistance,
} from "../../shared/utils/trip-time";

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IonModal],
  template: ` <main class="screen">
    <p class="eyebrow">TRIP CAPTURE</p>
    @if (!state.active() && !success()) {
      <p class="muted">
        {{
          lang.text(
            "GPS is recorded during your trip, including while the screen is locked."
          )
        }}
      </p>
    }
    @if (success(); as done) {
      <h1>{{ lang.text("Trip saved") }}</h1>
      <section class="glass">
        <p>{{ done.km }} km · {{ done.duration }}</p>
        <p class="muted">
          Saved to this device. Check History for synchronization status.
        </p>
        <a routerLink="/" class="primary">{{
          lang.text("Back to dashboard")
        }}</a>
      </section>
    } @else if (state.active(); as trip) {
      <h1>{{ lang.text(ending() ? "End trip" : "Active trip") }}</h1>
      <section class="glass cab">
        <p class="eyebrow">{{ trip.tripCode ?? "PENDING TRIP" }}</p>
        <h2>{{ trip.customerName }}</h2>
        <p>{{ trip.driver }} · {{ trip.vehicle }}</p>
        <p>{{ format(startTime(trip)) }}</p>
        <p>
          {{
            trip.start?.location?.address ??
              trip.authoritative?.startAddress ??
              "Start address unavailable"
          }}
        </p>
        <p>Start odometer · {{ startKm(trip) }} km</p>
        <strong class="timer">{{ duration(elapsedSeconds(trip)) }}</strong>
        <p>
          {{
            lang.text(
              tracking.recording()
                ? "GPS route recording"
                : "GPS tracking starting"
            )
          }}
        </p>
      </section>
      @if (tracking.issue()) {
        <p class="notice">
          {{ tracking.issue() }}
          <button class="link" (click)="tracking.refresh()">
            {{ lang.text("Retry location") }}
          </button>
        </p>
      }
      @if (!ending()) {
        <button type="button" class="primary" (click)="beginEnd()">
          {{ lang.text("End trip") }}
        </button>
      } @else {
        <form
          class="glass form"
          [formGroup]="endForm"
          (ngSubmit)="review(trip)"
        >
          <label
            >{{ lang.text("Ending odometer (km)")
            }}<input
              type="number"
              class="odometer"
              inputmode="decimal"
              min="0"
              step="0.001"
              formControlName="km"
          /></label>
          <label
            >{{ lang.text("Trip type")
            }}<select formControlName="tripType">
              <option value="PICKUP">{{ lang.text("Pickup") }}</option>
              <option value="DROP">{{ lang.text("Drop") }}</option>
              <option value="OTHER">{{ lang.text("Other") }}</option>
            </select></label
          >
          <label
            >{{ lang.text("Remarks (optional)")
            }}<textarea formControlName="remarks"></textarea>
          </label>
          <button
            class="secondary"
            type="button"
            (click)="capture()"
            [disabled]="locating()"
          >
            {{
              position()
                ? lang.text("Retry location")
                : locating()
                  ? "Capturing…"
                  : lang.text("Capture location")
            }}
          </button>
          @if (position(); as gps) {
            <p class="notice">
              {{
                gps.address ??
                  gps.latitude.toFixed(5) + ", " + gps.longitude.toFixed(5)
              }}
              · ±{{ gps.accuracy.toFixed(0) }} m
            </p>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button type="submit" class="primary">
            {{ lang.text("Review completion") }}
          </button>
        </form>
      }
    } @else {
      <h1>{{ lang.text("Start trip") }}</h1>
      @if (state.snapshot().context; as context) {
        <section class="glass">
          <h2>{{ context.driver.fullName }}</h2>
          <p>
            {{
              context.assignment?.vehicle?.registrationNumber ??
                "No assigned cab"
            }}
          </p>
          <p class="muted">
            {{ context.vendor.vendorName
            }}{{ context.manager?.name ? " · " + context.manager?.name : "" }} ·
            {{ format(nowIso()) }}
          </p>
        </section>
      }
      @if (!state.snapshot().context?.assignment) {
        <p class="notice">
          An active assignment is required. Contact management.
        </p>
      } @else {
        <form class="glass form" [formGroup]="startForm" (ngSubmit)="start()">
          <button class="secondary" type="button" (click)="openCustomers()">
            {{
              selected()?.companyName ?? lang.text("Select customer company")
            }}
          </button>
          <label
            >{{ lang.text("Starting odometer (km)")
            }}<input
              type="number"
              class="odometer"
              inputmode="decimal"
              min="0"
              step="0.001"
              formControlName="km"
          /></label>
          <label
            >{{ lang.text("Remarks (optional)")
            }}<textarea formControlName="remarks"></textarea>
          </label>
          <button
            class="secondary"
            type="button"
            (click)="capture()"
            [disabled]="locating()"
          >
            {{
              position()
                ? lang.text("Retry location")
                : locating()
                  ? "Capturing…"
                  : lang.text("Capture location")
            }}
          </button>
          @if (position(); as gps) {
            <p class="notice">
              {{
                gps.address ??
                  gps.latitude.toFixed(5) + ", " + gps.longitude.toFixed(5)
              }}
              · ±{{ gps.accuracy.toFixed(0) }} m
            </p>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button class="primary" [disabled]="busy()" type="submit">
            {{ busy() ? "Saving…" : lang.text("Start trip") }}
          </button>
        </form>
      }
    }
    <ion-modal
      [isOpen]="selecting()"
      [initialBreakpoint]="0.75"
      [breakpoints]="[0, 0.75, 1]"
      (didDismiss)="selecting.set(false)"
    >
      <ng-template
        ><section class="sheet">
          <h2>{{ lang.text("Select customer") }}</h2>
          <label
            >{{ lang.text("Search company") }}<input [formControl]="query"
          /></label>
          @for (customer of choices(); track customer.id) {
            <button class="record" (click)="choose(customer)">
              <strong>{{ customer.companyName }}</strong><small>{{
                customer.branchName ?? customer.city
              }}</small>
            </button>
          } @empty {
            <p class="muted">No matching authorized customers.</p>
          }
        </section></ng-template
      >
    </ion-modal>
    <ion-modal
      [isOpen]="!!confirmation()"
      [initialBreakpoint]="0.65"
      [breakpoints]="[0, 0.65, 1]"
      (didDismiss)="confirmation.set(undefined)"
    >
      <ng-template>
        @if (confirmation(); as item) {
          <section class="sheet">
            <h2>{{ lang.text("Confirm completion") }}</h2>
            <p>{{ item.trip.customerName }} · {{ item.trip.vehicle }}</p>
            <p>{{ startKm(item.trip) }} → {{ item.km }} km</p>
            <p>{{ item.distance }} km · {{ item.duration }}</p>
            <p>{{ item.type }}</p>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button class="primary" (click)="complete()" [disabled]="busy()">
              {{ lang.text("Confirm end trip") }}
            </button>
            <button class="secondary" (click)="confirmation.set(undefined)">
              Keep editing
            </button>
          </section>
        }
      </ng-template>
    </ion-modal>
  </main>`,
})
export class TripsPage {
  readonly tracking = inject(TrackingState);
  readonly lang = inject(LanguageService);
  readonly state = inject(TripState);
  private readonly gps = inject(LocationService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly destroy = inject(DestroyRef);
  readonly format = formatTime;
  readonly duration = durationLabel;
  readonly now = signal(Date.now());
  readonly nowIso = () => new Date(this.now()).toISOString();
  readonly position = signal<LocationPoint | undefined>(undefined);
  readonly error = signal("");
  readonly locating = signal(false);
  readonly busy = signal(false);
  readonly ending = signal(false);
  readonly selecting = signal(false);
  readonly selected = signal<Customer | undefined>(undefined);
  readonly choices = signal<Customer[]>([]);
  readonly success = signal<{ km: number; duration: string } | undefined>(
    undefined,
  );
  readonly confirmation = signal<
    | {
        trip: LocalTrip;
        km: number;
        distance: number;
        duration: string;
        type: TripType;
        time: string;
        location: LocationPoint;
        remarks: string;
      }
    | undefined
  >(undefined);
  readonly query = this.fb.control("");
  readonly startForm = this.fb.group({
    km: this.fb.control<number | null>(null, Validators.required),
    remarks: "",
  });
  readonly endForm = this.fb.group({
    km: this.fb.control<number | null>(null, Validators.required),
    remarks: "",
    tripType: this.fb.control<TripType>("PICKUP"),
  });
  constructor() {
    this.choices.set(this.state.snapshot().customers);
    this.query.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((term) =>
          from(this.state.searchCustomers(term)).pipe(
            catchError(() =>
              of(
                this.state
                  .snapshot()
                  .customers.filter((item) =>
                    item.companyName.toLowerCase().includes(term.toLowerCase()),
                  ),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((items) => this.choices.set(items));
    interval(1000)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.now.set(Date.now()));
  }
  startTime(trip: LocalTrip) {
    return trip.start?.time ?? trip.authoritative?.startTime;
  }
  startKm(trip: LocalTrip) {
    return trip.start?.km ?? trip.authoritative?.startKm ?? 0;
  }
  elapsedSeconds(trip: LocalTrip) {
    return elapsed(this.startTime(trip) ?? this.nowIso(), this.now());
  }
  choose(customer: Customer) {
    this.selected.set(customer);
    this.selecting.set(false);
  }
  openCustomers() {
    this.choices.set(this.state.snapshot().customers);
    this.selecting.set(true);
    void this.state
      .searchCustomers(this.query.value)
      .then((items) => this.choices.set(items))
      .catch(() => undefined);
  }
  beginEnd() {
    this.error.set("");
    this.position.set(undefined);
    this.ending.set(true);
    void this.capture();
  }

  async capture() {
    if (this.locating()) return;
    this.error.set("");
    this.locating.set(true);
    try {
      this.position.set(await this.gps.capture());
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? error.message
          : "Could not capture GPS. Retry outdoors.",
      );
    } finally {
      this.locating.set(false);
    }
  }

  async start() {
    const customer = this.selected();
    const location = this.position();
    const { km, remarks } = this.startForm.getRawValue();
    if (!customer || !location || !this.validKm(km)) {
      this.error.set(
        "Select a company, enter a valid odometer and capture your location.",
      );
      return;
    }
    await this.run(async () => {
      await this.state.start(customer, {
        km,
        remarks: remarks.trim(),
        location,
        time: new Date().toISOString(),
      });
      this.position.set(undefined);
      this.startForm.reset();
    });
  }
  review(trip: LocalTrip) {
    const { km, tripType, remarks } = this.endForm.getRawValue();
    const location = this.position();
    const time = new Date().toISOString();
    if (!location || !this.validKm(km) || km < this.startKm(trip)) {
      this.error.set(
        "Capture GPS and enter an odometer at least as high as the start.",
      );
      return;
    }
    this.error.set("");
    this.confirmation.set({
      trip,
      km,
      type: tripType,
      remarks: remarks.trim(),
      location,
      time,
      distance: tripDistance(this.startKm(trip), km),
      duration: durationLabel(
        elapsed(this.startTime(trip) ?? time, Date.parse(time)),
      ),
    });
  }
  async complete() {
    const item = this.confirmation();
    if (!item) return;
    await this.run(async () => {
      await this.state.end(item.trip, {
        km: item.km,
        tripType: item.type,
        remarks: item.remarks,
        location: item.location,
        time: item.time,
      });
      this.confirmation.set(undefined);
      this.success.set({ km: item.distance, duration: item.duration });
      this.ending.set(false);
    });
  }
  private validKm(value: number | null): value is number {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 10_000_000 &&
      Math.abs(value * 1000 - Math.round(value * 1000)) < 0.00001
    );
  }
  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    try {
      await action();
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : "Could not save this trip.",
      );
    } finally {
      this.busy.set(false);
    }
  }
}

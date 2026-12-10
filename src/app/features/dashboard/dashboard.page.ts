import { LanguageService } from "../../core/services/language.service";
import { Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { SessionService } from "../../core/auth/session.service";
import { TripState } from "../../core/services/trip-state";
import { formatTime } from "../../shared/utils/trip-time";

@Component({
  standalone: true,
  imports: [RouterLink],
  template: ` <main class="screen">
    <p class="eyebrow">DRIVER WORKSPACE</p>
    <h1>Hello, {{ auth.user()?.fullName }}</h1>
    <p class="muted">Manage your cab and trips.</p>
    @if (!state.online()) {
      <p class="notice">Offline · trips are saved on this device.</p>
    }
    @if (state.issue()) {
      <p class="notice" role="status">
        {{ state.issue() }}
        <button class="link" (click)="state.refresh()">Retry</button>
      </p>
    }
    @if (state.busy() && !state.snapshot().context) {
      <div class="glass loading" role="status">Loading your assignment…</div>
    }
    @if (state.snapshot().context?.assignment; as assigned) {
      <section class="glass cab">
        <p class="eyebrow">ASSIGNED CAB</p>
        <strong class="plate">{{ assigned.vehicle.registrationNumber }}</strong>
        <p>
          {{ assigned.vehicle.manufacturer }} {{ assigned.vehicle.model }} ·
          {{ assigned.vehicle.vehicleType }}
        </p>
      </section>
    } @else if (state.snapshot().context) {
      <section class="glass">
        <h2>{{ lang.text("No assigned cab") }}</h2>
        <p class="muted">
          Contact management if you need a vehicle for your next trip.
        </p>
      </section>
    }
    <div class="stats">
      <section class="glass">
        <strong>{{ state.summary()?.totalTrips ?? "—" }}</strong
        ><span>{{ lang.text("Trips today") }}</span>
      </section>
      <section class="glass">
        <strong>{{ state.summary()?.totalKm ?? "—" }}</strong
        ><span>{{ lang.text("Today’s kilometres") }}</span>
      </section>
    </div>
    @if (state.active(); as trip) {
      <section class="glass">
        <h2>{{ lang.text("Active trip") }}</h2>
        <p>{{ trip.customerName }} · {{ trip.vehicle }}</p>
        <a routerLink="/trips" class="primary">{{
          lang.text("Open active trip")
        }}</a>
      </section>
    } @else {
      <a
        routerLink="/trips"
        class="primary"
        [class.disabled]="!state.snapshot().context?.assignment"
        [attr.aria-disabled]="!state.snapshot().context?.assignment"
        (click)="
          !state.snapshot().context?.assignment && $event.preventDefault()
        "
        >{{ lang.text("Start new trip") }}</a
      >
    }
    @if (state.pending()) {
      <section class="glass inline">
        <span>{{ state.pending() }} trip record(s) to review or sync</span
        ><button
          class="secondary"
          (click)="state.refresh()"
          [disabled]="!state.online()"
        >
          {{ lang.text("Sync") }}
        </button>
      </section>
    }
    <section class="glass">
      <div class="inline">
        <h2>{{ lang.text("Recent trips") }}</h2>
        <a routerLink="/history" class="link">{{ lang.text("History") }}</a>
      </div>
      @for (trip of state.recent(); track trip.id) {
        <a [routerLink]="['/history', trip.id]" class="record"
          ><span
            ><strong>{{ trip.customerNameSnapshot }}</strong
            ><small>{{ format(trip.startTime) }}</small></span
          ><span>{{ trip.totalKm ?? "—" }} km</span></a
        >
      } @empty {
        <p class="muted">No recent synchronized trips to show.</p>
      }
    </section>
  </main>`,
})
export class DashboardPage {
  readonly lang = inject(LanguageService);
  readonly state = inject(TripState);
  readonly auth = inject(SessionService);
  readonly format = formatTime;
  constructor() {
    void this.state.refresh().catch(() => undefined);
  }
}

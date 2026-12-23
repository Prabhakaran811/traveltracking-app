import { LanguageService } from "../../core/services/language.service";
import { Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonIcon } from "@ionic/angular/standalone";
import {
  arrowForwardOutline,
  calendarOutline,
  carSportOutline,
  chevronForwardOutline,
  personOutline,
  speedometerOutline,
  waterOutline,
} from "ionicons/icons";
import { SessionService } from "../../core/auth/session.service";
import { TripState } from "../../core/services/trip-state";
import { formatTime } from "../../shared/utils/trip-time";

@Component({
  standalone: true,
  imports: [RouterLink, IonIcon],
  template: `<main class="screen driver-home">
    <section class="driver-banner">
      <div class="driver-avatar">
        <ion-icon [icon]="icons.personOutline" aria-hidden="true" />
      </div>
      <div class="driver-identity">
        <h1>{{ auth.user()?.fullName }}</h1>
        <p>{{ lang.text("Driver") }}</p>
      </div>
      @if (state.snapshot().context?.assignment; as assigned) {
        <span class="registration-pill">{{
          assigned.vehicle.registrationNumber
        }}</span>
      }
    </section>

    <section class="glass dashboard-stats" aria-label="Today’s trip totals">
      <div>
        <ion-icon [icon]="icons.carSportOutline" aria-hidden="true" />
        <span>{{ lang.text("Trips today") }}</span>
        <strong>{{ state.summary()?.totalTrips ?? "—" }}</strong>
      </div>
      <div>
        <ion-icon [icon]="icons.speedometerOutline" aria-hidden="true" />
        <span>{{ lang.text("Today’s kilometres") }}</span>
        <strong>{{ state.summary()?.totalKm ?? "—" }} <small>km</small></strong>
      </div>
    </section>

    @if (!state.online()) {
      <p class="notice">Offline · trips are saved on this device.</p>
    }
    @if (state.issue()) {
      <div class="notice inline" role="status">
        <span>{{ state.issue() }}</span>
        <button class="link" (click)="state.refresh()">Retry</button>
      </div>
    }
    @if (state.busy() && !state.snapshot().context) {
      <div class="glass loading" role="status">Loading your assignment…</div>
    }

    <div class="driver-actions">
      @if (state.active()) {
        <a routerLink="/trips" class="glass driver-action">
          <ion-icon [icon]="icons.arrowForwardOutline" aria-hidden="true" />
          {{ lang.text("Open active trip") }}
        </a>
      } @else if (state.snapshot().context?.assignment) {
        <a routerLink="/trips" class="glass driver-action">
          <ion-icon [icon]="icons.carSportOutline" aria-hidden="true" />
          {{ lang.text("Start new trip") }}
        </a>
      } @else {
        <button class="glass driver-action" disabled>
          <ion-icon [icon]="icons.carSportOutline" aria-hidden="true" />
          {{ lang.text("Start new trip") }}
        </button>
      }
      <a routerLink="/fuel" class="glass driver-action">
        <ion-icon [icon]="icons.waterOutline" aria-hidden="true" />
        {{ lang.text("Fuel") }}
      </a>
    </div>

    @if (state.active(); as trip) {
      <section class="glass dashboard-panel">
        <h2>{{ lang.text("Active trip") }}</h2>
        <p>{{ trip.customerName }} · {{ trip.vehicle }}</p>
      </section>
    }
    @if (state.snapshot().context?.assignment; as assigned) {
      <section class="glass dashboard-panel">
        <h2>{{ lang.text("Assigned vehicle") }}</h2>
        <div class="vehicle-line">
          <ion-icon [icon]="icons.carSportOutline" aria-hidden="true" />
          <div>
            <strong>{{ assigned.vehicle.registrationNumber }}</strong>
            <p class="muted">
              {{ assigned.vehicle.manufacturer }} {{ assigned.vehicle.model }} ·
              {{ assigned.vehicle.vehicleType }}
            </p>
          </div>
        </div>
      </section>
    } @else if (state.snapshot().context) {
      <section class="glass dashboard-panel">
        <h2>{{ lang.text("No assigned cab") }}</h2>
        <p class="muted">
          Contact management if you need a vehicle for your next trip.
        </p>
      </section>
    }
    @if (state.pending()) {
      <section class="glass inline">
        <span>{{ state.pending() }} trip record(s) to review or sync</span>
        <button
          class="secondary"
          (click)="state.refresh()"
          [disabled]="!state.online()"
        >
          {{ lang.text("Sync") }}
        </button>
      </section>
    }
    <section class="glass dashboard-panel">
      <div class="inline">
        <h2>
          <ion-icon [icon]="icons.calendarOutline" aria-hidden="true" />{{
            lang.text("Recent trips")
          }}
        </h2>
        <a routerLink="/history" class="link">{{ lang.text("History") }}</a>
      </div>
      @for (trip of state.recent(); track trip.id) {
        <a [routerLink]="['/history', trip.id]" class="record">
          <span
            ><strong>{{ trip.customerNameSnapshot }}</strong
            ><small>{{ format(trip.startTime) }}</small></span
          >
          <span class="record-tail"
            >{{ trip.totalKm ?? "—" }} km
            <ion-icon [icon]="icons.chevronForwardOutline" aria-hidden="true"
          /></span>
        </a>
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
  readonly icons = {
    arrowForwardOutline,
    calendarOutline,
    carSportOutline,
    chevronForwardOutline,
    personOutline,
    speedometerOutline,
    waterOutline,
  };
  constructor() {
    void this.state.refresh().catch(() => undefined);
  }
}

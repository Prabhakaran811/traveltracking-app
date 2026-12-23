import { LanguageService } from "../../core/services/language.service";
import { Component, effect, inject, untracked } from "@angular/core";
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Keyboard } from "@capacitor/keyboard";
import { IonApp, IonIcon } from "@ionic/angular/standalone";
import {
  calendarOutline,
  carSportOutline,
  homeOutline,
  personCircleOutline,
  waterOutline,
} from "ionicons/icons";
import { SessionService } from "../../core/auth/session.service";
import { TripState } from "../../core/services/trip-state";
import { FuelState } from "../../core/services/fuel-state";
import { TrackingState } from "../../core/services/tracking-state";

@Component({
  selector: "vt-app",
  standalone: true,
  imports: [IonApp, IonIcon, RouterOutlet, RouterLink, RouterLinkActive],
  template: ` <ion-app
    ><div class="app-frame">
      @if (auth.state() === "ready") {
        <header class="app-bar">
          <a routerLink="/" class="app-brand">VT Holidays</a
          ><button
            class="language-button"
            (click)="lang.toggle()"
            aria-label="Switch language"
          >
            {{ lang.language() === "en" ? "தமிழ்" : "English" }}</button
          ><span class="connection" [class.offline]="!trips.online()"
            ><i></i
            >{{ lang.text(trips.online() ? "Connected" : "Offline") }}</span
          >
        </header>
      }
      <div class="route-content"><router-outlet /></div>
      @if (auth.state() === "ready") {
        <nav class="bottom-nav" aria-label="Driver navigation">
          <a
            routerLink="/"
            routerLinkActive="selected"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            ><ion-icon [icon]="icons.homeOutline" aria-hidden="true" />{{
              lang.text("Home")
            }}</a
          >
          <a
            routerLink="/trips"
            routerLinkActive="selected"
            ariaCurrentWhenActive="page"
            ><ion-icon [icon]="icons.carSportOutline" aria-hidden="true" />{{
              lang.text("Trips")
            }}</a
          >
          <a
            routerLink="/history"
            routerLinkActive="selected"
            ariaCurrentWhenActive="page"
            ><ion-icon [icon]="icons.calendarOutline" aria-hidden="true" />{{
              lang.text("History")
            }}</a
          >
          <a
            routerLink="/fuel"
            routerLinkActive="selected"
            ariaCurrentWhenActive="page"
            ><ion-icon [icon]="icons.waterOutline" aria-hidden="true" />{{
              lang.text("Fuel")
            }}</a
          >
          <a
            routerLink="/profile"
            routerLinkActive="selected"
            ariaCurrentWhenActive="page"
            ><ion-icon
              [icon]="icons.personCircleOutline"
              aria-hidden="true"
            />{{ lang.text("Profile") }}</a
          >
        </nav>
      }
    </div></ion-app
  >`,
})
export class AppComponent {
  readonly lang = inject(LanguageService);
  readonly icons = {
    calendarOutline,
    carSportOutline,
    homeOutline,
    personCircleOutline,
    waterOutline,
  };
  readonly auth = inject(SessionService);
  readonly trips = inject(TripState);
  private readonly fuel = inject(FuelState);
  readonly tracking = inject(TrackingState);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const state = this.auth.state();
      if (state === "ready") void this.trips.refresh().catch(() => undefined);
      if (state === "ready" && this.trips.online())
        untracked(() => void this.fuel.sync().catch(() => undefined));
      if (state === "signed-out") {
        this.trips.reset();
        this.fuel.clear();
        if (this.router.url !== "/login")
          void this.router.navigateByUrl("/login", { replaceUrl: true });
      }
    });
    void this.trips.initializeNetwork().catch(() => undefined);
    if (Capacitor.getPlatform() === "android") {
      void App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void this.fuel.sync().catch(() => undefined);
      });
      effect(() => {
        const signedIn = this.auth.state() === "ready";
        void StatusBar.setStyle({
          style: signedIn ? Style.Dark : Style.Light,
        }).catch(() => undefined);
        void StatusBar.setBackgroundColor({
          color: signedIn ? "#083776" : "#edf4ff",
        }).catch(() => undefined);
      });
      void Keyboard.addListener("keyboardWillShow", () =>
        document.body.classList.add("keyboard-open"),
      );
      void Keyboard.addListener("keyboardWillHide", () =>
        document.body.classList.remove("keyboard-open"),
      );
      void App.addListener("backButton", ({ canGoBack }) => {
        if (this.auth.state() === "password-change") return;
        if (canGoBack && this.router.url !== "/") window.history.back();
        else if (this.router.url !== "/" && this.auth.state() === "ready")
          void this.router.navigateByUrl("/");
        else void App.minimizeApp();
      });
    }
  }
}

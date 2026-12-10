import { LanguageService } from "../../core/services/language.service";
import { Component, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { SessionService } from "../../core/auth/session.service";
import { TripState } from "../../core/services/trip-state";
import { environment } from "../../../environments/environment";

@Component({
  standalone: true,
  imports: [RouterLink],
  template: ` <main class="screen">
    <p class="eyebrow">YOUR ACCOUNT</p>
    <h1>{{ lang.text("Profile") }}</h1>
    <section class="glass">
      <h2>{{ auth.user()?.fullName }}</h2>
      @if (state.snapshot().context; as profile) {
        <dl>
          <dt>Driver code</dt>
          <dd>{{ profile.driver.driverCode }}</dd>
          <dt>Phone</dt>
          <dd>{{ profile.driver.phoneNumber }}</dd>
          <dt>Vendor</dt>
          <dd>{{ profile.vendor.vendorName }}</dd>
          <dt>Manager</dt>
          <dd>{{ profile.manager?.name ?? "—" }}</dd>
          <dt>Cab</dt>
          <dd>
            {{
              profile.assignment?.vehicle?.registrationNumber ??
                "No assigned cab"
            }}
          </dd>
        </dl>
      }
    </section>
    <section class="glass form">
      <p>VT Holidays Driver · {{ version }}</p>
      <a routerLink="/password" class="secondary">{{
        lang.text("Change password")
      }}</a
      ><button class="primary" (click)="logout()" [disabled]="busy()">
        {{ lang.text("Sign out") }}
      </button>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </section>
  </main>`,
})
export class ProfilePage {
  readonly lang = inject(LanguageService);
  readonly auth = inject(SessionService);
  readonly state = inject(TripState);
  readonly version = environment.version;
  readonly busy = signal(false);
  readonly error = signal("");
  private readonly router = inject(Router);
  async logout() {
    this.busy.set(true);
    this.error.set("");
    try {
      await this.auth.logout();
      this.state.reset();
      await this.router.navigateByUrl("/login", { replaceUrl: true });
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : "Sign-out could not complete.",
      );
    } finally {
      this.busy.set(false);
    }
  }
}

import { LanguageService } from "../../core/services/language.service";
import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { Router } from "@angular/router";
import { SessionService } from "../../core/auth/session.service";

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  template: ` <main class="auth-page">
    <div class="auth-brand">
      <button
        class="language-button"
        type="button"
        (click)="lang.toggle()"
        aria-label="Switch language"
      >
        {{ lang.language() === "en" ? "தமிழ்" : "English" }}
      </button>
      <div class="auth-logo">
        <img
          src="branding/vt-holidays-logo.jpeg"
          alt="VT Holidays Tours and Travels"
        />
      </div>
    </div>
    @if (auth.state() === "password-change" || router.url === "/password") {
      <h1>{{ lang.text("Change password") }}</h1>
      <p class="muted">Choose a new password to continue securely.</p>
      <form class="glass form" [formGroup]="changeForm" (ngSubmit)="change()">
        <label
          >{{ lang.text("Current password")
          }}<input
            type="password"
            autocomplete="current-password"
            formControlName="current"
        /></label>
        <label
          >{{ lang.text("New password")
          }}<input
            type="password"
            autocomplete="new-password"
            formControlName="replacement"
        /></label>
        <label
          >{{ lang.text("Confirm password")
          }}<input
            type="password"
            autocomplete="new-password"
            formControlName="confirm"
        /></label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button type="submit" class="primary" [disabled]="busy()">
          {{ busy() ? "Updating…" : lang.text("Update password") }}
        </button>
        @if (auth.state() === "ready") {
          <button
            type="button"
            class="secondary"
            (click)="router.navigateByUrl('/profile')"
          >
            Back to profile
          </button>
        }
      </form>
    } @else {
      <h1>VT Holidays Driver</h1>
      <p class="muted">
        Sign in to record your trips and view your assigned cab.
      </p>
      <form class="glass form" [formGroup]="loginForm" (ngSubmit)="login()">
        <label
          >{{ lang.text("Username")
          }}<input
            autocomplete="username"
            autocapitalize="none"
            formControlName="username"
        /></label>
        <label
          >{{ lang.text("Password")
          }}<input
            [type]="show() ? 'text' : 'password'"
            autocomplete="current-password"
            formControlName="password"
        /></label>
        <button type="button" class="link" (click)="show.set(!show())">
          {{ lang.text(show() ? "Hide password" : "Show password") }}
        </button>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="primary" type="submit" [disabled]="busy()">
          {{ busy() ? "Signing in…" : lang.text("Sign in") }}
        </button>
      </form>
    }
  </main>`,
})
export class AuthPage {
  readonly lang = inject(LanguageService);
  readonly auth = inject(SessionService);
  readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly loginForm = this.fb.group({
    username: ["", Validators.required],
    password: ["", Validators.required],
  });
  readonly changeForm = this.fb.group({
    current: ["", Validators.required],
    replacement: ["", Validators.required],
    confirm: ["", Validators.required],
  });
  readonly busy = signal(false);
  readonly error = signal("");
  readonly show = signal(false);

  async login() {
    if (this.busy()) return;
    const { username, password } = this.loginForm.getRawValue();
    if (!username.trim() || !password) {
      this.error.set("Enter your username and password.");
      return;
    }
    await this.run(async () => {
      await this.auth.login(username.trim(), password);
      this.loginForm.reset();
      await this.router.navigateByUrl(
        this.auth.state() === "password-change" ? "/password" : "/",
        { replaceUrl: true },
      );
    });
  }

  async change() {
    if (this.busy()) return;
    const { current, replacement, confirm } = this.changeForm.getRawValue();
    if (
      !current ||
      [...replacement].length < 12 ||
      new TextEncoder().encode(replacement).length > 72 ||
      replacement !== confirm ||
      current === replacement
    ) {
      this.error.set(
        "Use a different password with at least 12 characters and confirm it.",
      );
      return;
    }
    await this.run(async () => {
      await this.auth.changePassword(current, replacement);
      this.changeForm.reset();
      await this.router.navigateByUrl("/login", { replaceUrl: true });
    });
  }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.error.set("");
    try {
      await action();
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      this.busy.set(false);
    }
  }
}

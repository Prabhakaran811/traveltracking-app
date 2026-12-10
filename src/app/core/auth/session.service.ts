import { Injectable, inject, signal } from "@angular/core";
import { Capacitor } from "@capacitor/core";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";
import { ApiError, nativeRequest } from "../services/native-http";
import { TripDatabase } from "../storage/database";
import {
  hasDriverAccess,
  type AuthUser,
  type SavedSession,
  type SessionState,
  type TokenPair,
} from "../models/session";

const storageKey = "vt-driver-session";

@Injectable({ providedIn: "root" })
export class SessionService {
  private readonly database = inject(TripDatabase);
  readonly state = signal<SessionState>("starting");
  readonly user = signal<AuthUser | null>(null);
  private accessToken?: string;
  private saved?: SavedSession;
  private refreshing?: Promise<string>;

  token() {
    return this.accessToken;
  }

  private async persist(record: SavedSession) {
    await SecureStorage.set(storageKey, JSON.stringify(record));
    this.saved = record;
  }

  async restore() {
    if (Capacitor.getPlatform() !== "android") {
      this.state.set("signed-out");
      return;
    }
    try {
      const value = await SecureStorage.get(storageKey);
      this.saved =
        typeof value === "string"
          ? (JSON.parse(value) as SavedSession)
          : undefined;
      if (
        !this.saved?.refreshToken ||
        Date.parse(this.saved.sessionExpiresAt) <= Date.now()
      ) {
        await this.clear();
        return;
      }
      const accessToken = await this.refresh();
      const user = await nativeRequest<AuthUser>("/auth/me", {
        headers: { Authorization: "Bearer " + accessToken },
      });
      if (!hasDriverAccess(user)) {
        await this.clear();
        return;
      }
      await this.persist({ ...this.saved, user });
      this.user.set(user);
      this.state.set(user.mustChangePassword ? "password-change" : "ready");
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 0 &&
        this.saved &&
        hasDriverAccess(this.saved.user) &&
        !this.saved.user.mustChangePassword
      ) {
        const cached = await this.database
          .read(this.saved.user.id)
          .catch(() => undefined);
        if (
          cached?.context &&
          cached.context.driver.id === this.saved.user.profiles?.driverId
        ) {
          this.user.set(this.saved.user);
          this.state.set("ready");
          return;
        }
      }
      if (error instanceof ApiError && error.status === 401) await this.clear();
      this.state.set("signed-out");
    }
  }

  async login(username: string, password: string) {
    const response = await nativeRequest<TokenPair & { user: AuthUser }>(
      "/auth/login",
      { method: "POST", data: { username, password, transport: "native" } },
    );
    if (!hasDriverAccess(response.user)) {
      await nativeRequest("/auth/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + response.accessToken },
      }).catch(() => undefined);
      throw new ApiError(
        403,
        "DRIVER_PROFILE_REQUIRED",
        "An active driver profile is required. Contact management.",
      );
    }
    await this.persist({
      user: response.user,
      refreshToken: response.refreshToken,
      sessionExpiresAt: response.sessionExpiresAt,
    });
    this.accessToken = response.accessToken;
    this.user.set(response.user);
    this.state.set(
      response.user.mustChangePassword ? "password-change" : "ready",
    );
  }

  refresh() {
    this.refreshing ??= this.rotate().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  private async rotate() {
    const previous = this.saved;
    if (!previous?.refreshToken)
      throw new ApiError(401, "INVALID_TOKEN", "Please sign in again.");
    try {
      const tokens = await nativeRequest<TokenPair>("/auth/refresh", {
        method: "POST",
        data: { refreshToken: previous.refreshToken },
      });
      await this.persist({
        user: previous.user,
        refreshToken: tokens.refreshToken,
        sessionExpiresAt: tokens.sessionExpiresAt,
      });
      this.accessToken = tokens.accessToken;
      return tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await this.clear();
      throw error;
    }
  }

  async changePassword(currentPassword: string, newPassword: string) {
    const token = this.accessToken ?? (await this.refresh());
    await nativeRequest("/auth/change-password", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      data: { currentPassword, newPassword },
    });
    await this.clear();
  }

  async logout() {
    const token = this.accessToken ?? (await this.refresh());
    await nativeRequest("/auth/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
    });
    await this.clear();
  }

  private async clear() {
    this.accessToken = undefined;
    this.saved = undefined;
    this.user.set(null);
    this.state.set("signed-out");
    if (Capacitor.getPlatform() === "android")
      await SecureStorage.remove(storageKey);
  }
}

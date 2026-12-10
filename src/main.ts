import { inject, provideAppInitializer } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { provideRouter } from "@angular/router";
import { provideIonicAngular } from "@ionic/angular/standalone";
import { AppComponent } from "./app/shared/layouts/app.component";
import { SessionService } from "./app/core/auth/session.service";
import { driverGuard } from "./app/core/guards/driver.guard";
import { authInterceptor } from "./app/core/interceptors/auth.interceptor";

bootstrapApplication(AppComponent, {
  providers: [
    provideIonicAngular(),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAppInitializer(() => inject(SessionService).restore()),
    provideRouter([
      {
        path: "login",
        loadComponent: () =>
          import("./app/features/auth/auth.page").then((m) => m.AuthPage),
      },
      {
        path: "password",
        loadComponent: () =>
          import("./app/features/auth/auth.page").then((m) => m.AuthPage),
      },
      {
        path: "",
        pathMatch: "full",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/dashboard/dashboard.page").then(
            (m) => m.DashboardPage,
          ),
      },
      {
        path: "trips",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/trips/trips.page").then((m) => m.TripsPage),
      },
      {
        path: "fuel",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/fuel/fuel.page").then((m) => m.FuelPage),
      },
      {
        path: "history",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/history/history.page").then(
            (m) => m.HistoryPage,
          ),
      },
      {
        path: "history/:id",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/history/history.page").then(
            (m) => m.TripSheetPage,
          ),
      },
      {
        path: "profile",
        canActivate: [driverGuard],
        loadComponent: () =>
          import("./app/features/profile/profile.page").then(
            (m) => m.ProfilePage,
          ),
      },
      { path: "**", redirectTo: "" },
    ]),
  ],
}).catch(() => {
  document.body.textContent = "VT Holidays Driver could not start.";
});

import { inject } from "@angular/core";
import { Router, type CanActivateFn } from "@angular/router";
import { SessionService } from "../auth/session.service";

export const driverGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.state() === "ready") return true;
  return router.createUrlTree([
    session.state() === "password-change" ? "/password" : "/login",
  ]);
};

import { inject } from "@angular/core";
import { HttpResponse, type HttpInterceptorFn } from "@angular/common/http";
import { from } from "rxjs";
import { SessionService } from "../auth/session.service";
import { ApiError, nativeRequest } from "../services/native-http";

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith("/driver-api/")) return next(request);
  const session = inject(SessionService);
  const call = async () => {
    const url = request.urlWithParams.replace("/driver-api", "");
    const send = (token: string) =>
      nativeRequest(url, {
        method: request.method,
        data: request.body ?? undefined,
        headers: {
          Authorization: "Bearer " + token,
          ...(request.headers.get("Idempotency-Key")
            ? { "Idempotency-Key": request.headers.get("Idempotency-Key")! }
            : {}),
        },
      });
    const token = session.token() ?? (await session.refresh());
    try {
      return new HttpResponse({ body: await send(token) });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      const renewed =
        session.token() !== token
          ? (session.token() ?? (await session.refresh()))
          : await session.refresh();
      return new HttpResponse({ body: await send(renewed) });
    }
  };
  return from(call());
};

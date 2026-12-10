import { Capacitor, CapacitorHttp, type HttpOptions } from "@capacitor/core";
import { environment } from "../../../environments/environment";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function nativeRequest<T>(
  path: string,
  options: Omit<HttpOptions, "url"> = {},
): Promise<T> {
  if (Capacitor.getPlatform() !== "android")
    throw new ApiError(
      0,
      "ANDROID_REQUIRED",
      "Open the Android application to connect to the transport API.",
    );
  let response;
  try {
    response = await CapacitorHttp.request({
      url: environment.apiBaseUrl.replace(/\/$/, "") + path,
      method: "GET",
      connectTimeout: 10000,
      readTimeout: 16000,
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.data !== undefined && {
          "Content-Type": "application/json",
        }),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError(0, "OFFLINE", "Could not reach the transport server.");
  }
  const payload = response.data as
    | { success?: boolean; message?: string; errorCode?: string; data?: T }
    | undefined;
  if (!payload?.success || response.status >= 400)
    throw new ApiError(
      response.status,
      payload?.errorCode ?? "REQUEST_FAILED",
      payload?.message ?? "The server could not complete the request.",
    );
  return payload.data as T;
}

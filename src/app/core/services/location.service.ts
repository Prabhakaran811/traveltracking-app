import { Injectable, InjectionToken, inject } from "@angular/core";
import { Geolocation } from "@capacitor/geolocation";
import { CapacitorHttp } from "@capacitor/core";
import { environment } from "../../../environments/environment";
import type { LocationPoint } from "../models/trip";

export interface Geocoder {
  reverse(latitude: number, longitude: number): Promise<string | undefined>;
}
export const GEOCODER = new InjectionToken<Geocoder>("geocoder", {
  factory: () => ({
    async reverse(latitude, longitude) {
      if (!environment.reverseGeocodeUrl) return undefined;
      const url = new URL(environment.reverseGeocodeUrl);
      if (url.protocol !== "https:") return undefined;
      const response = await CapacitorHttp.get({
        url: url.href,
        params: { latitude: String(latitude), longitude: String(longitude) },
        connectTimeout: 4000,
        readTimeout: 4000,
      });
      const address: unknown = response.data?.address;
      return response.status < 400 && typeof address === "string"
        ? address.slice(0, 500)
        : undefined;
    },
  }),
});

@Injectable({ providedIn: "root" })
export class LocationService {
  private readonly geocoder = inject(GEOCODER);

  async capture(): Promise<LocationPoint> {
    let permission = await Geolocation.checkPermissions();
    if (
      permission.location !== "granted" &&
      permission.coarseLocation !== "granted"
    ) {
      permission = await Geolocation.requestPermissions({
        permissions: ["location", "coarseLocation"],
      });
    }
    if (
      permission.location !== "granted" &&
      permission.coarseLocation !== "granted"
    ) {
      throw new Error(
        "Location permission is required. Allow location access in Android settings and retry.",
      );
    }
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: permission.location === "granted",
      timeout: 12000,
      maximumAge: 0,
    });
    const { latitude, longitude, accuracy } = position.coords;
    const address = await this.geocoder
      .reverse(latitude, longitude)
      .catch(() => undefined);
    return {
      latitude,
      longitude,
      accuracy,
      capturedAt: new Date(position.timestamp).toISOString(),
      address,
    };
  }
}

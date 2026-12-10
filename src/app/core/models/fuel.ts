export const fuelTypes = [
  "PETROL",
  "DIESEL",
  "CNG",
  "ELECTRIC",
  "HYBRID",
  "OTHER",
] as const;
export type FuelType = (typeof fuelTypes)[number];
export type FuelDetails = {
  fuelType: FuelType;
  odometer: number;
  quantityMl: number;
  pricePaise: number;
  fullTank: boolean;
  stationName?: string;
  stationAddress?: string;
  gps?: { latitude: number; longitude: number; accuracy: number };
  paymentMethod?: string;
  paidBy?: string;
  receiptNumber?: string;
  remarks?: string;
};
export type CreateFuel = FuelDetails & {
  clientId: string;
  assignmentId: string;
  fueledAt: string;
  expectsReceipt?: boolean;
};
export type FuelEntry = FuelDetails & {
  id: string;
  fuelEntryId: string;
  vehicleNumber: string;
  driverName: string;
  vendorName: string;
  managerName?: string;
  fueledAt: string;
  totalPaise: number;
  receiptStatus: "MISSING" | "PENDING_UPLOAD" | "ATTACHED";
  latitude?: number;
  longitude?: number;
  accuracy?: number;
};
export type FuelReceipt = { url: string; expiresIn: number };
export type FuelDraft = {
  id: string;
  create?: CreateFuel;
  correction?: FuelDetails;
  serverId?: string;
  receiptPath?: string;
  issue?: string;
  conflict?: boolean;
};

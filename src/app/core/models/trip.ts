export type TripType = "PICKUP" | "DROP" | "OTHER";
export type TripStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export interface LocationPoint {
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: string;
  address?: string;
}
export interface TripEvent {
  time: string;
  location: LocationPoint;
  km: number;
  remarks?: string;
}
export interface StartTrip extends TripEvent {
  assignmentId: string;
  customerId: string;
  clientTripId: string;
}
export interface EndTrip extends TripEvent {
  operationId: string;
  tripType: TripType;
}
export interface Customer {
  id: string;
  companyName: string;
  branchName?: string;
  city: string;
}
export interface DriverContext {
  driver: {
    id: string;
    driverCode: string;
    fullName: string;
    phoneNumber: string;
  };
  vendor: { id: string; vendorName: string };
  manager: { id: string; name?: string; code: string } | null;
  assignment: {
    id: string;
    assignedAt: string;
    vehicle: {
      id: string;
      registrationNumber: string;
      manufacturer: string;
      model: string;
      vehicleType: string;
    };
  } | null;
}
export interface Trip {
  id: string;
  tripId: string;
  clientTripId: string;
  tripDate: string;
  driverNameSnapshot: string;
  vehicleNumberSnapshot: string;
  customerNameSnapshot: string;
  customerId: string;
  status: TripStatus;
  startTime: string;
  endTime?: string;
  startKm: number;
  endKm?: number;
  totalKm?: number;
  durationSeconds?: number;
  startAddress?: string;
  endAddress?: string;
  tripType?: TripType;
  remarks?: string;
  startRemarks?: string;
}
export interface LocalTrip {
  clientId: string;
  serverId?: string;
  tripCode?: string;
  customerName: string;
  vehicle: string;
  driver: string;
  start?: StartTrip;
  end?: EndTrip;
  authoritative?: Trip;
  state: "pending" | "synced" | "conflict";
  conflict?: string;
  conflictCode?: string;
  conflictStage?: "START" | "END";
  reportedVersion?: string;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
export interface Summary {
  totalTrips: number;
  totalKm: number;
}
export interface Snapshot {
  context?: DriverContext;
  customers: Customer[];
  trips: LocalTrip[];
}

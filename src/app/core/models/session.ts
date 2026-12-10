export interface AuthUser {
  id: string;
  fullName: string;
  username: string;
  role: string;
  roles?: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  profiles?: { driverId?: string | null };
}
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  sessionExpiresAt: string;
}
export interface SavedSession {
  user: AuthUser;
  refreshToken: string;
  sessionExpiresAt: string;
}
export type SessionState =
  "starting" | "signed-out" | "ready" | "password-change";
export const hasDriverAccess = (user: AuthUser) =>
  user.isActive &&
  (user.roles ?? [user.role]).includes("DRIVER") &&
  !!user.profiles?.driverId;

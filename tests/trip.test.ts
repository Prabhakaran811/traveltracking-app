import assert from "node:assert/strict";
import { test } from "node:test";
import { hasDriverAccess } from "../src/app/core/models/session.ts";
import {
  durationLabel,
  elapsed,
  historyStart,
  localDay,
  tripDistance,
} from "../src/app/shared/utils/trip-time.ts";

test("native application accepts an active multi-role driver with a driver profile", () => {
  const account = {
    id: "1",
    fullName: "Driver",
    username: "driver",
    role: "VENDOR",
    roles: ["VENDOR", "DRIVER"],
    isActive: true,
    mustChangePassword: false,
    profiles: { driverId: "driver-1" },
  };
  assert.equal(hasDriverAccess(account), true);
  assert.equal(hasDriverAccess({ ...account, isActive: false }), false);
  assert.equal(
    hasDriverAccess({ ...account, profiles: { driverId: null } }),
    false,
  );
  assert.equal(hasDriverAccess({ ...account, roles: ["VENDOR"] }), false);
});
test("midnight in Asia/Kolkata does not reset elapsed duration", () => {
  const start = "2025-01-01T18:20:00.000Z";
  const end = "2025-01-01T18:40:00.000Z";
  assert.equal(localDay(new Date(start)), "2025-01-01");
  assert.equal(localDay(new Date(end)), "2025-01-02");
  assert.equal(durationLabel(elapsed(start, Date.parse(end))), "00:20:00");
  assert.equal(tripDistance(100.123, 105.124), 5.001);
});
test("history uses Asia/Kolkata calendar filters and Monday weeks", () => {
  assert.equal(historyStart("week", "2026-12-09"), "2026-12-07");
  assert.equal(historyStart("month", "2026-12-09"), "2026-12-01");
});

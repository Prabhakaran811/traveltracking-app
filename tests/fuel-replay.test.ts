import assert from "node:assert/strict";
import { test } from "node:test";
import type { FuelDraft } from "../src/app/core/models/fuel.ts";
import { replayFuelDraft } from "../src/app/shared/utils/fuel-replay.ts";
test("fuel replay keeps the image on failed upload and does not create the entry again", async () => {
  const draft: FuelDraft = {
    id: "local-id",
    receiptPath: "receipt.jpg",
    create: {
      clientId: "local-id",
      assignmentId: "assignment",
      fueledAt: "2026-12-09T12:00:00Z",
      fuelType: "DIESEL",
      odometer: 100,
      quantityMl: 1000,
      pricePaise: 9500,
      fullTank: false,
      stationName: "Sample",
      paymentMethod: "Cash",
      paidBy: "Driver",
    },
  };
  let fail = true;
  const log: string[] = [];
  const operations: Parameters<typeof replayFuelDraft>[1] = {
    async create(input) {
      log.push("create:" + input.clientId);
      return "server-id";
    },
    async upload(id, path) {
      log.push(id + ":" + path);
      if (fail) throw new Error("offline");
    },
    async save(value) {
      log.push("save:" + (value.receiptPath ?? "attached"));
    },
    async removePhoto(path) {
      log.push("delete:" + path);
    },
    async finish(id) {
      log.push("finish:" + id);
    },
  };
  await assert.rejects(replayFuelDraft(draft, operations), /offline/);
  assert.equal(draft.receiptPath, "receipt.jpg");
  assert.equal(draft.serverId, "server-id");
  assert.deepEqual(log, [
    "create:local-id",
    "save:receipt.jpg",
    "server-id:receipt.jpg",
  ]);
  fail = false;
  await replayFuelDraft(draft, operations);
  assert.deepEqual(log.slice(3), [
    "server-id:receipt.jpg",
    "save:attached",
    "delete:receipt.jpg",
    "finish:local-id",
  ]);
});

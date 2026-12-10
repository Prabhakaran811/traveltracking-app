import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compressReceipt,
  receiptDimensions,
} from "../src/app/shared/utils/receipt-image.ts";

test("receipt sizing preserves aspect ratio and never enlarges a small image", () => {
  assert.deepEqual(receiptDimensions(4000, 2000), { width: 1600, height: 800 });
  assert.deepEqual(receiptDimensions(300, 900), { width: 300, height: 900 });
  assert.deepEqual(receiptDimensions(1000, 2500), { width: 640, height: 1600 });
  assert.throws(() => receiptDimensions(0, 5));
});

test("receipt compression draws a resized JPEG and avoids a second encode when already small", async (t) => {
  const calls: number[] = [];
  let closed = false;
  const bitmap = {
    width: 3200,
    height: 1600,
    close: () => {
      closed = true;
    },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob: (done: (blob: Blob) => void, type: string, quality: number) => {
      calls.push(quality);
      done(new Blob([new Uint8Array(180_000)], { type }));
    },
  };
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: async () => bitmap,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => canvas },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "createImageBitmap");
    Reflect.deleteProperty(globalThis, "document");
  });
  const receipt = await compressReceipt(new Blob(["test"]));
  assert.equal(receipt.type, "image/jpeg");
  assert.deepEqual(calls, [0.78]);
  assert.deepEqual([canvas.width, canvas.height], [1600, 800]);
  assert.equal(closed, true);
});

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { amountToMinorUnits, verifyHitPaySignature } from "./hitpay.js";

test("amountToMinorUnits parses PHP amounts without rounding", () => {
  assert.equal(amountToMinorUnits("125"), 12500);
  assert.equal(amountToMinorUnits("125.5"), 12550);
  assert.equal(amountToMinorUnits("125.50"), 12550);
  assert.equal(amountToMinorUnits("125.555"), null);
});

test("verifyHitPaySignature accepts only the matching raw request body", () => {
  const body = Buffer.from('{"status":"completed"}');
  const salt = "test-webhook-salt";
  const signature = createHmac("sha256", salt).update(body).digest("hex");

  assert.equal(verifyHitPaySignature(body, signature, salt), true);
  assert.equal(verifyHitPaySignature(Buffer.from('{"status":"failed"}'), signature, salt), false);
  assert.equal(verifyHitPaySignature(body, signature, "wrong-salt"), false);
  assert.equal(verifyHitPaySignature(body, "bad-signature", salt), false);
});

import { createHmac, timingSafeEqual } from "node:crypto";

export function amountToMinorUnits(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] || "").padEnd(2, "0"));
  const amount = whole * 100 + fraction;
  return Number.isSafeInteger(amount) ? amount : null;
}

export function verifyHitPaySignature(rawBody, signature, salt) {
  if (!Buffer.isBuffer(rawBody) || !salt || typeof signature !== "string" || !/^[\da-f]{64}$/i.test(signature)) {
    return false;
  }
  const expected = createHmac("sha256", salt).update(rawBody).digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

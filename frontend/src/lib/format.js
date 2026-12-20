export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value === "number") return new Date(value);
  if (typeof value === "object" && "seconds" in value) return new Date(value.seconds * 1000);
  return new Date(value);
}

export function formatDate(value, options = {}) {
  const date = toDate(value);
  if (!date || Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(date);
}

export function formatTime(value) {
  const date = toDate(value);
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PH", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatMoney(centavos = 0) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: centavos % 100 === 0 ? 0 : 2,
  }).format(centavos / 100);
}

export function normalizePhone(value) {
  return String(value || "").replace(/[^\d+\-\s().]/g, "").trim();
}

export function isValidPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function phoneHref(value) {
  const digits = String(value || "").replace(/[^\d+]/g, "");
  return digits.length > 1 ? `tel:${digits}` : "";
}

export function initials(name = "") {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function isHttpsUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  const messages = {
    "auth/email-already-in-use": "An account with this email already exists.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/wrong-password": "The email or password is incorrect.",
    "auth/user-not-found": "The email or password is incorrect.",
    "auth/weak-password": "Choose a password with at least 8 characters.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Cannot connect to Firebase. Check your internet connection.",
    "storage/unauthorized": "You do not have permission to upload this image.",
    "storage/retry-limit-exceeded": "The upload took too long. Please try again.",
  };
  return messages[error?.code] || error?.message?.replace(/^Firebase:\s*/i, "") || fallback;
}

export function haversineKm(a, b) {
  if (!a || !b) return Infinity;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const earthRadius = 6371;
  const latitudeDistance = toRadians(b.lat - a.lat);
  const longitudeDistance = toRadians(b.lng - a.lng);
  const value = Math.sin(latitudeDistance / 2) ** 2
    + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(longitudeDistance / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function classNames(...values) {
  return values.filter(Boolean).join(" ");
}

export const unlimitedCapacityValue = 999_999;

export function isUnlimitedCapacity(event) {
  return Boolean(event?.capacityUnlimited);
}

export function remainingTickets(event) {
  if (!event) return 0;
  if (isUnlimitedCapacity(event)) return Infinity;
  return Math.max(0, (event.capacity || 0) - (event.soldCount || 0) - (event.reservedCount || 0));
}

export const walletStates = {
  ready: { label: "Ready to go", pill: "status-valid" },
  checked_in: { label: "Checked in", pill: "status-checked_in" },
  ended: { label: "Event ended", pill: "status-expired" },
};

export function ticketWalletState(ticket, event) {
  if (ticket?.status === "checked_in") return "checked_in";
  const start = toDate(event?.startAt);
  if (!start || event?.status === "cancelled" || start <= new Date()) return "ended";
  return "ready";
}

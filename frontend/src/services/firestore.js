import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { remainingTickets } from "../lib/format.js";

export async function getEvent(eventId) {
  const snapshot = await getDoc(doc(db, "events", eventId));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function reserveFreeTickets(eventId, quantity, attendeePhone = "") {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 6) {
    throw new Error("Choose between 1 and 6 tickets.");
  }
  if (!auth.currentUser) throw new Error("Please log in to continue.");

  return runTransaction(db, async (transaction) => {
    const profileSnapshot = await transaction.get(doc(db, "users", auth.currentUser.uid));
    if (!profileSnapshot.exists()) throw new Error("Your account profile could not be found.");
    const profile = profileSnapshot.data();
    const eventRef = doc(db, "events", eventId);
    const eventSnapshot = await transaction.get(eventRef);
    if (!eventSnapshot.exists()) throw new Error("This event is not available.");

    const event = eventSnapshot.data();
    if (event.status !== "published") throw new Error("Tickets are not available for this event.");
    const startAt = event.startAt?.toDate ? event.startAt.toDate() : new Date(event.startAt);
    if (startAt <= new Date()) throw new Error("This event has already started.");
    if ((event.priceCentavos || 0) !== 0) throw new Error("This event requires paid checkout.");

    const available = remainingTickets(event);
    if (quantity > available) throw new Error(`Only ${Math.max(0, available)} tickets remain.`);

    const orderRef = doc(collection(db, "orders"));
    const ticketRefs = Array.from({ length: quantity }, () => doc(collection(db, "tickets")));
    const timestamp = serverTimestamp();
    const reference = `ES-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 31]).join("")}`;
    const phone = String(attendeePhone || "").trim() || null;

    transaction.set(orderRef, {
      reference,
      eventId,
      attendeeId: auth.currentUser.uid,
      attendeeName: profile.fullName,
      attendeeEmail: profile.email || auth.currentUser.email || "",
      attendeePhone: phone,
      quantity,
      totalCentavos: 0,
      eventStartAt: event.startAt,
      paymentProvider: "free",
      status: "paid",
      ticketIds: ticketRefs.map((ticketRef) => ticketRef.id),
      paidAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    ticketRefs.forEach((ticketRef) => {
      const bytes = crypto.getRandomValues(new Uint8Array(6));
      const code = `ES-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
      transaction.set(ticketRef, {
        orderId: orderRef.id,
        eventId,
        attendeeId: auth.currentUser.uid,
        attendeeName: profile.fullName,
        code,
        status: "valid",
        createdAt: timestamp,
      });
    });

    transaction.update(eventRef, {
      soldCount: (event.soldCount || 0) + quantity,
      reservedCount: event.reservedCount || 0,
      lastFreeReservationOrderId: orderRef.id,
      updatedAt: timestamp,
    });

    return { orderId: orderRef.id };
  });
}

export async function reserveManualPaidTickets(eventId, quantity, attendeePhone) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 6) {
    throw new Error("Choose between 1 and 6 tickets.");
  }
  if (!auth.currentUser) throw new Error("Please log in to continue.");
  const phone = String(attendeePhone || "").trim();
  if (!phone) throw new Error("Add a contact number for the organizer.");

  return runTransaction(db, async (transaction) => {
    const profileSnapshot = await transaction.get(doc(db, "users", auth.currentUser.uid));
    if (!profileSnapshot.exists()) throw new Error("Your account profile could not be found.");
    const profile = profileSnapshot.data();

    const eventRef = doc(db, "events", eventId);
    const eventSnapshot = await transaction.get(eventRef);
    if (!eventSnapshot.exists()) throw new Error("This event is not available.");
    const event = eventSnapshot.data();
    if (event.status !== "published") throw new Error("Tickets are not available for this event.");
    const startAt = event.startAt?.toDate ? event.startAt.toDate() : new Date(event.startAt);
    if (startAt <= new Date()) throw new Error("This event has already started.");
    if (!event.priceCentavos || event.priceCentavos <= 0) throw new Error("This event is not a paid event.");
    if (!event.hitPayPaymentLink) throw new Error("This event does not have a HitPay payment link.");

    const available = remainingTickets(event);
    if (quantity > available) throw new Error(`Only ${Math.max(0, available)} tickets remain.`);

    const orderRef = doc(collection(db, "orders"));
    const timestamp = serverTimestamp();
    const reference = `ES-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 31]).join("")}`;
    transaction.set(orderRef, {
      reference,
      eventId,
      attendeeId: auth.currentUser.uid,
      attendeeName: profile.fullName,
      attendeeEmail: profile.email || auth.currentUser.email || "",
      attendeePhone: phone,
      quantity,
      totalCentavos: event.priceCentavos * quantity,
      eventStartAt: event.startAt,
      paymentProvider: "hitpay_manual",
      paymentLink: event.hitPayPaymentLink,
      status: "pending_manual",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    transaction.update(eventRef, {
      reservedCount: (event.reservedCount || 0) + quantity,
      lastManualReservationOrderId: orderRef.id,
      updatedAt: timestamp,
    });
    return { orderId: orderRef.id };
  });
}

export async function deletePendingManualOrder(orderId) {
  return deleteDoc(doc(db, "orders", orderId));
}

export async function refundManualHitPayOrder(orderId, organizerId) {
  const orderSnapshot = await getDoc(doc(db, "orders", orderId));
  if (!orderSnapshot.exists()) throw new Error("Booking not found.");
  const order = orderSnapshot.data();
  if (order.status !== "pending_manual" || order.paymentProvider !== "hitpay_manual") {
    throw new Error("Only unpaid HitPay requests can be marked for a refund.");
  }
  const timestamp = serverTimestamp();
  await updateDoc(doc(db, "orders", orderId), {
    status: "refund_required",
    refundRequestedBy: organizerId,
    refundRequestedAt: timestamp,
    updatedAt: timestamp,
  });
  return { reference: order.reference, totalCentavos: order.totalCentavos, attendeeName: order.attendeeName };
}

export async function confirmManualHitPayOrder(orderId, organizerId) {
  return runTransaction(db, async (transaction) => {
    const orderRef = doc(db, "orders", orderId);
    const orderSnapshot = await transaction.get(orderRef);
    if (!orderSnapshot.exists()) throw new Error("Booking not found.");
    const order = orderSnapshot.data();
    if (order.status !== "pending_manual" || order.paymentProvider !== "hitpay_manual") {
      throw new Error("This booking is no longer waiting for payment confirmation.");
    }

    const eventRef = doc(db, "events", order.eventId);
    const eventSnapshot = await transaction.get(eventRef);
    if (!eventSnapshot.exists()) throw new Error("Event not found.");
    const event = eventSnapshot.data();
    const startAt = event.startAt?.toDate ? event.startAt.toDate() : new Date(event.startAt);
    const available = remainingTickets(event);
    if (event.status !== "published" || startAt <= new Date()) {
      throw new Error("This event is no longer accepting ticket confirmations.");
    }
    if (order.quantity > available) {
      throw new Error("There are not enough tickets remaining. Do not confirm this payment; arrange a refund.");
    }

    const ticketRefs = Array.from({ length: order.quantity }, () => doc(collection(db, "tickets")));
    const timestamp = serverTimestamp();
    transaction.update(orderRef, {
      status: "paid",
      ticketIds: ticketRefs.map((ticketRef) => ticketRef.id),
      manualConfirmedBy: organizerId,
      paidAt: timestamp,
      updatedAt: timestamp,
    });
    transaction.update(eventRef, {
      soldCount: (event.soldCount || 0) + order.quantity,
      lastManualConfirmationOrderId: orderId,
      updatedAt: timestamp,
    });
    ticketRefs.forEach((ticketRef) => {
      const bytes = crypto.getRandomValues(new Uint8Array(6));
      const code = `ES-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
      transaction.set(ticketRef, {
        orderId,
        eventId: order.eventId,
        attendeeId: order.attendeeId,
        attendeeName: order.attendeeName,
        code,
        status: "valid",
        createdAt: timestamp,
      });
    });
    return { eventTitle: event.title, quantity: order.quantity };
  });
}

export async function checkInTicket(eventId, rawCode, organizerId) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!eventId || !code) throw new Error("Enter a ticket code.");

  const matches = await getDocs(query(
    collection(db, "tickets"),
    where("eventId", "==", eventId),
    where("code", "==", code),
    limit(2),
  ));
  if (!matches.docs.length) throw new Error("Ticket not found.");
  if (matches.docs.length > 1) throw new Error("This ticket code is ambiguous. Contact support.");

  const ticketRef = matches.docs[0].ref;
  return runTransaction(db, async (transaction) => {
    const ticketSnapshot = await transaction.get(ticketRef);
    if (!ticketSnapshot.exists()) throw new Error("Ticket not found.");
    const ticket = ticketSnapshot.data();
    if (ticket.eventId !== eventId) throw new Error("This ticket belongs to a different event.");

    const eventRef = doc(db, "events", eventId);
    const eventSnapshot = await transaction.get(eventRef);
    if (!eventSnapshot.exists()) throw new Error("Event not found.");
    const event = eventSnapshot.data();
    if (event.organizerId !== organizerId) throw new Error("You can only check in guests at your own events.");
    if (ticket.status === "checked_in") throw new Error("This ticket has already been checked in.");
    if (ticket.status !== "valid") throw new Error("This ticket is not valid.");

    transaction.update(ticketRef, {
      status: "checked_in",
      checkedInAt: serverTimestamp(),
      checkedInBy: organizerId,
    });
    return {
      ticket: { id: ticketSnapshot.id, ...ticket },
      eventTitle: event.title,
      attendeeName: ticket.attendeeName,
    };
  });
}

export function subscribePublishedEvents(callback, onError) {
  return onSnapshot(
    query(collection(db, "events"), where("status", "in", ["published", "cancelled"]), orderBy("startAt", "asc")),
    (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export function subscribeOrganizerEvents(organizerId, callback, onError) {
  return onSnapshot(
    query(collection(db, "events"), where("organizerId", "==", organizerId), orderBy("createdAt", "desc")),
    (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export async function saveEvent(eventId, values) {
  const reference = eventId ? doc(db, "events", eventId) : doc(collection(db, "events"));
  const payload = {
    ...values,
    updatedAt: serverTimestamp(),
  };
  if (eventId) {
    await updateDoc(reference, payload);
  } else {
    await setDoc(reference, { ...payload, createdAt: serverTimestamp() });
  }
  return reference.id;
}

export function subscribeUserOrders(userId, callback, onError) {
  return onSnapshot(
    query(collection(db, "orders"), where("attendeeId", "==", userId), orderBy("createdAt", "desc")),
    (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export function subscribeEventOrders(eventId, callback, onError) {
  return onSnapshot(
    query(collection(db, "orders"), where("eventId", "==", eventId), orderBy("createdAt", "desc")),
    (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export function subscribeOrdersForEvents(eventIds, callback, onError) {
  const uniqueIds = [...new Set(eventIds)];
  if (!uniqueIds.length) {
    callback([]);
    return () => {};
  }

  const ordersByEvent = new Map();
  const unsubscribers = uniqueIds.map((eventId) => subscribeEventOrders(eventId, (orders) => {
    ordersByEvent.set(eventId, orders);
    callback([...ordersByEvent.values()].flat());
  }, onError));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

export async function getOrdersForEvents(eventIds) {
  if (!eventIds.length) return [];
  const snapshots = await Promise.all(eventIds.map((eventId) => getDocs(
    query(collection(db, "orders"), where("eventId", "==", eventId))
  )));
  return snapshots.flatMap((snapshot) => snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
}

export async function getTicketsForOrder(orderId, attendeeId) {
  const snapshot = await getDocs(query(
    collection(db, "tickets"),
    where("orderId", "==", orderId),
    where("attendeeId", "==", attendeeId),
  ));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getTicketsForEvent(eventId) {
  const snapshot = await getDocs(query(collection(db, "tickets"), where("eventId", "==", eventId)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export function subscribeTicketsForEvent(eventId, callback, onError) {
  return onSnapshot(query(collection(db, "tickets"), where("eventId", "==", eventId)), (snapshot) => {
    callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, onError);
}

export function subscribeOrder(orderId, callback, onError) {
  return onSnapshot(doc(db, "orders", orderId), (snapshot) => {
    callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
  }, onError);
}

export async function getOrganizerSocials(organizerId) {
  if (!organizerId) return null;
  const snapshot = await getDoc(doc(db, "organizerSocials", organizerId));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function saveOrganizerSocials(organizerId, values) {
  await setDoc(doc(db, "organizerSocials", organizerId), {
    ...values,
    updatedAt: serverTimestamp(),
  });
}

export async function addSavedEvent(userId, eventId) {
  await setDoc(doc(db, "savedEvents", `${userId}_${eventId}`), {
    userId,
    eventId,
    createdAt: serverTimestamp(),
  });
}

export async function removeSavedEvent(userId, eventId) {
  const { deleteDoc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "savedEvents", `${userId}_${eventId}`));
}

export function subscribeSavedEvents(userId, callback, onError) {
  return onSnapshot(
    query(collection(db, "savedEvents"), where("userId", "==", userId)),
    (snapshot) => callback(snapshot.docs.map((item) => item.data().eventId)),
    onError
  );
}

export async function getAllUsers() {
  const snapshot = await getDocs(collection(db, "users"));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getAllEvents() {
  const snapshot = await getDocs(collection(db, "events"));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getAllOrders() {
  const snapshot = await getDocs(collection(db, "orders"));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

const projectId = process.env.FIREBASE_PROJECT_ID || "demo-eventsphere";
const useEmulator = process.argv.includes("--emulator");
const reset = process.argv.includes("--reset");
if (useEmulator) {
  process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
}
const emulator = useEmulator || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
initializeApp({ ...(emulator ? {} : { credential: applicationDefault() }), projectId });
const db = getFirestore();
const auth = getAuth();

const writes = [];
const queue = (ref, data) => writes.push(["set", ref, data]);

async function flush() {
  for (let index = 0; index < writes.length; index += 400) {
    const batch = db.batch();
    for (const [op, ref, data] of writes.slice(index, index + 400)) {
      if (op === "delete") batch.delete(ref);
      else batch.set(ref, data, { merge: true });
    }
    await batch.commit();
  }
  const total = writes.length;
  writes.length = 0;
  return total;
}

async function purge(collections) {
  if (!emulator) throw new Error("--reset only works against the Firebase emulator.");
  let removed = 0;
  for (const name of collections) {
    const snapshot = await db.collection(name).get();
    snapshot.docs.forEach((item) => writes.push(["delete", item.ref]));
    removed += snapshot.docs.length;
    await flush();
  }
  return removed;
}

async function ensureAccount(email, password, profile) {
  let account;
  try { account = await auth.getUserByEmail(email); }
  catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    if (!emulator && !password) throw new Error(`Set a seed password for ${email}.`);
    account = await auth.createUser({ email, password: password || "EventSphere123!", displayName: profile.fullName, emailVerified: true });
  }
  queue(db.collection("users").doc(account.uid), {
    city: "Manila",
    phone: "",
    ...profile,
    email,
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return account.uid;
}

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 3_600_000);
}

function eventDate(days, hour) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const random = makeRandom(20261218);
const between = (min, max) => min + Math.floor(random() * (max - min + 1));
const referenceNumber = () => `ES-${Array.from({ length: 8 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[between(0, 31)]).join("")}`;
const ticketCode = () => `ES-${Array.from({ length: 6 }, () => between(0, 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;

const hosts = {
  maya: {
    email: process.env.SEED_ORGANIZER_EMAIL || "organizer@eventsphere.demo",
    password: process.env.SEED_ORGANIZER_PASSWORD,
    profile: { firstName: "Maya", lastName: "Santos", fullName: "Maya Santos", role: "organizer", city: "Makati", phone: "0917 555 0101" },
    socials: {
      instagram: "https://instagram.com/mayasantos.events",
      facebook: "https://facebook.com/eventsphere.ph",
      tiktok: "",
      youtube: "",
      website: "https://eventsphere.ph/hosts/maya-santos",
    },
  },
  diego: {
    email: "diego@eventsphere.demo",
    profile: { firstName: "Diego", lastName: "Ramirez", fullName: "Diego Ramirez", role: "organizer", city: "Manila", phone: "0918 555 0104" },
    socials: {
      instagram: "https://instagram.com/kapemanila",
      facebook: "",
      tiktok: "https://tiktok.com/@kapemanila",
      youtube: "",
      website: "https://kapemanila.ph",
    },
  },
  lila: {
    email: "lila@eventsphere.demo",
    profile: { firstName: "Lila", lastName: "Bautista", fullName: "Lila Bautista", role: "organizer", city: "Quezon City", phone: "0919 555 0107" },
    socials: {
      instagram: "https://instagram.com/riversidesound.ph",
      facebook: "https://facebook.com/riversidesoundph",
      tiktok: "",
      youtube: "https://youtube.com/@riversidesound",
      website: "",
    },
  },
};

const attendeeSeed = [
  ["Nadine", "Villanueva", "guest@eventsphere.demo", "Makati", "0917 555 0142"],
  ["Jomarc", "Dela Cruz", "jomarc@eventsphere.demo", "Quezon City", "0918 555 0119"],
  ["Precy", "Mendoza", "precy@eventsphere.demo", "Manila", "0919 555 0126"],
  ["Anton", "Reyes", "anton@eventsphere.demo", "Taguig", "0920 555 0133"],
  ["Bea", "Salazar", "bea@eventsphere.demo", "Marikina", "0917 555 0157"],
  ["Miko", "Tan", "miko@eventsphere.demo", "Pasig", "0918 555 0164"],
  ["Elaine", "Manalo", "elaine@eventsphere.demo", "Quezon City", "0919 555 0171"],
  ["Carlo", "Gonzales", "carlo@eventsphere.demo", "Muntinlupa", "0920 555 0188"],
];

const events = [
  {
    id: "ceramics-at-art-in-island",
    host: "maya",
    title: "Hand-Build Ceramics Night at Art in Island",
    category: "Arts",
    summary: "Shape your first bowl or planter with a working ceramicist, then unwind in the studio garden.",
    description: "A relaxed beginners-only session for curious hands. You will learn pinch and coil building, then shape a small bowl or planter you can take home once it is fired.\n\nAll clay, tools, glazing, firing, and a welcome glass of wine or sparkling juice are included. Wear clothes that can get muddy, and keep your nails short. Finished pieces are ready for pickup at the museum café about two weeks later.",
    venueName: "Art in Island",
    address: "1910 Orient Street, Commonwealth Avenue",
    city: "Quezon City",
    region: "NCR",
    lat: 14.6528,
    lng: 121.0488,
    startAt: eventDate(6, 18),
    endAt: eventDate(6, 21),
    capacity: 24,
    priceCentavos: 120_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/hand-build-ceramics-night",
    coverImage: "/images/pottery-workshop-v2.jpg",
    status: "published",
    bookings: { orders: 6, qty: [2, 4], span: [3, 150] },
  },
  {
    id: "tawa-club-poblacion",
    host: "maya",
    title: "Tawa Club: Poblacion Comedy Night",
    category: "Community",
    summary: "Four of the city's sharpest comics, one brick wall, and a room that will absolutely laugh too loud.",
    description: "An intimate showcase from the Manila stand-up community. Four headliners do a tight twenty minutes each, with a closer finishing the night.\n\nDoors open at 7 PM and the first set starts at 8 PM. Seating is unreserved, so come early if you want a table. The venue is 21 and over, and valid ID is checked at the door.",
    venueName: "Balete Bar",
    address: "Galileo Street, Poblacion",
    city: "Makati",
    region: "NCR",
    lat: 14.5597,
    lng: 121.0128,
    startAt: eventDate(9, 20),
    endAt: eventDate(9, 23),
    capacity: 40,
    priceCentavos: 35_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/tawa-club-poblacion",
    coverImage: "/images/comedy-club-night.png",
    status: "published",
    bookings: { orders: 13, qty: [2, 4], span: [2, 160], soldOut: true },
  },
  {
    id: "sunday-social-market",
    host: "maya",
    title: "The Sunday Social: Market & Plant Fair",
    category: "Markets",
    summary: "Slow Sunday energy with 60-plus stalls of plants, ceramics, vintage finds and really good food.",
    description: "Spend the day outdoors among Manila's independent makers. Expect a thoughtful lineup of houseplants and propagation stations, small-batch ceramics, vintage clothing, fresh bakes, and a coffee corner running all morning.\n\nEntry is free and vendors take cash or GCash. Well-behaved dogs on leash are welcome, and there is shaded seating if you need a break.",
    venueName: "Crystal Oasis Events Building",
    address: "Mariting Road, Project 8",
    city: "Quezon City",
    region: "NCR",
    lat: 14.6775,
    lng: 121.0510,
    startAt: eventDate(2, 9),
    endAt: eventDate(2, 17),
    capacity: 250,
    priceCentavos: 0,
    hitPayPaymentLink: "",
    coverImage: "/images/weekend-market.png",
    status: "published",
    bookings: { orders: 16, qty: [2, 4], span: [1, 120] },
  },
  {
    id: "luneta-sunrise-run",
    host: "maya",
    title: "Luneta Sunrise Run Crew: 5K for a Cause",
    category: "Wellness",
    summary: "A no-pressure 5K around Luneta at sunrise, with a group breakfast after. Walkers very welcome.",
    description: "Lace up for a relaxed, community-paced 5K through Rizal Park before the city wakes up. Walkers, joggers, parents with strollers and first-time runners all run this one together.\n\nEvery entry supports a neighborhood feeding program. The route has two water stations, a group warm-up led by a local run crew, and a post-run breakfast social with rice, eggs, and a lot of high-fives.",
    venueName: "Rizal Park (Luneta)",
    address: "Aduana Street, Ermita",
    city: "Manila",
    region: "NCR",
    lat: 14.5822,
    lng: 120.9790,
    startAt: eventDate(16, 6),
    endAt: eventDate(16, 9),
    capacity: 300,
    priceCentavos: 25_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/luneta-sunrise-run",
    coverImage: "/images/fun-run-5k.png",
    status: "published",
    bookings: { orders: 11, qty: [2, 4], span: [4, 170] },
  },
  {
    id: "ilaw-manila-art-trail",
    host: "maya",
    title: "ILAW: Manila Art Trail After Dark",
    category: "Arts",
    summary: "The National Museum's galleries stay open late, with curators on hand and live acoustic sets.",
    description: "One evening a month, the fine arts galleries open after hours for a slower way to look at paintings. Docents from the museum lead short walkthroughs at 7 and 8 PM, and a live acoustic set runs in the central hall between tours.\n\nYour ticket covers entry and the guided walkthroughs. The café stays open, and the gift shop sells prints. Cloakroom service is available for bags larger than A4.",
    venueName: "National Museum of Fine Arts",
    address: "Padre Faura Street, Ermita",
    city: "Manila",
    region: "NCR",
    lat: 14.5866,
    lng: 120.9842,
    startAt: eventDate(12, 18),
    endAt: eventDate(12, 22),
    capacity: 200,
    priceCentavos: 28_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/ilaw-art-trail",
    coverImage: "/images/art-gallery-evening.png",
    status: "published",
    bookings: { orders: 9, qty: [2, 4], span: [2, 155] },
  },
  {
    id: "kanto-food-crawl",
    host: "maya",
    title: "Kanto Food Crawl: Quiapo to Binondo",
    category: "Food",
    summary: "Six stops across two of the oldest food neighborhoods in the city, guided by people who grew up there.",
    description: "Walk the short distance between Quiapo and Binondo eating your way through it: pancit miki, fresh lumpia, hopia off the griddle, kwek-kwek, and a dessert stop that has been running since the 1960s.\n\nThe crawl covers about 2.5 km on foot over four hours. Every stop is included in your ticket, and the portions add up to a full meal. Bring comfortable shoes and an appetite.",
    venueName: "Binondo Town Plaza",
    address: "Ongpin Street, Binondo",
    city: "Manila",
    region: "NCR",
    lat: 14.5955,
    lng: 120.9875,
    startAt: eventDate(8, 16),
    endAt: eventDate(8, 20),
    capacity: 60,
    priceCentavos: 55_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/kanto-food-crawl",
    coverImage: "/images/food-market.jpg",
    status: "published",
    bookings: { orders: 8, qty: [2, 3], span: [3, 140] },
  },
  {
    id: "harvest-table-dinner",
    host: "maya",
    title: "Harvest Table: Long-Table Community Dinner",
    category: "Community",
    summary: "One long table, forty strangers, and a shared Filipino dinner with nobody checking their phone.",
    description: "A monthly dinner for people who want to eat well and actually talk to each other. The chefs cook a family-style menu in front of you, and table cards keep the conversation moving past the weather.\n\nDinner includes six shared courses, rice, iced tea, and one house drink. Dietary needs are handled with a note at booking, and solo guests are always seated into a mixed group.",
    venueName: "The Central Park at Vertis North",
    address: "North Avenue, Triangle Park",
    city: "Quezon City",
    region: "NCR",
    lat: 14.6533,
    lng: 121.0497,
    startAt: eventDate(-6, 18),
    endAt: eventDate(-6, 22),
    capacity: 150,
    priceCentavos: 60_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/harvest-table",
    coverImage: "/images/community.jpg",
    status: "published",
    bookings: { orders: 9, qty: [2, 4], span: [200, 340], past: true },
  },
  {
    id: "sketchbook-sessions",
    host: "maya",
    title: "Sketchbook Sessions: Illustration Workshop",
    category: "Arts",
    summary: "A draft event — a two-hour sketch walk through the museum gardens with a working illustrator.",
    description: "Still being planned. The idea is a short guided sketch walk for absolute beginners, ending with a shared review of everyone's pages over coffee.\n\nThis event is a draft, so guests will not see it on the discovery page until it is published.",
    venueName: "Pinto Art Museum",
    address: "Marangan, Rodriguez",
    city: "Rodriguez",
    region: "CALABARZON",
    lat: 14.7069,
    lng: 121.1614,
    startAt: eventDate(24, 15),
    endAt: eventDate(24, 17),
    capacity: 30,
    priceCentavos: 90_000,
    hitPayPaymentLink: "",
    coverImage: "/images/pottery-workshop.jpg",
    status: "draft",
    bookings: { orders: 0, qty: [1, 1], span: [0, 0] },
  },
  {
    id: "kape-manila-throwdown",
    host: "diego",
    title: "Kape Manila: Barista Throwdown",
    category: "Food",
    summary: "Twelve of the city's best cafés compete on espresso, and you get to taste every entry.",
    description: "A weekend coffee competition in the middle of Ayala Triangle. Twelve Manila roasters and cafés pull the same bean three ways, and the crowd votes alongside a judging panel.\n\nYour ticket includes a tasting card with six espresso samples, a pour-over at the slow bar, and entry to the gear market. Bring a reusable cup for a refill discount at any stall.",
    venueName: "Ayala Triangle Gardens",
    address: "Ayala Avenue corner Paseo de Roxas",
    city: "Makati",
    region: "NCR",
    lat: 14.5545,
    lng: 121.0218,
    startAt: eventDate(5, 10),
    endAt: eventDate(5, 18),
    capacity: 400,
    priceCentavos: 38_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/kape-manila-throwdown",
    coverImage: "/images/coffee-festival.png",
    status: "published",
    bookings: { orders: 11, qty: [2, 4], span: [1, 130] },
  },
  {
    id: "indie-on-the-river",
    host: "diego",
    title: "Indie on the River: Three Bands, One Stage",
    category: "Music",
    summary: "An open-air evening of original music from Manila's independent scene, on the Marikina riverbank.",
    description: "Three homegrown acts play the riverside amphitheater: Luntian open the night, The Side Streets follow, and Mina and the Moons close with the full set.\n\nGates open at 6 PM and music starts at 7. Bring a picnic blanket — the grass steps are the best seat in the house. Vendors run food and drinks all evening, and the venue is fully open-air, so check the weather before you book.",
    venueName: "Marikina River Park Amphitheater",
    address: "Siglos Street, Sto. Niño",
    city: "Marikina",
    region: "NCR",
    lat: 14.6475,
    lng: 121.0956,
    startAt: eventDate(11, 18),
    endAt: eventDate(11, 23),
    capacity: 350,
    priceCentavos: 45_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/indie-on-the-river",
    coverImage: "/images/live-music.jpg",
    status: "published",
    bookings: { orders: 10, qty: [2, 4], span: [2, 150] },
  },
  {
    id: "ship-it-saturday",
    host: "diego",
    title: "Ship It Saturday: AI Prototypes for Makers",
    category: "Tech",
    summary: "Bring a half-formed idea and leave with a working prototype and someone to demo it to.",
    description: "A one-day build session for people who are not full-time engineers. You will scope an idea, wire up a working prototype with modern AI tooling, and present it in a five-minute demo round at 5 PM.\n\nBring a laptop and a charger. Lunch, snacks, mentors from local product teams, and a certificate of completion are included. Teams of up to three are welcome; solo attendees are grouped at the start of the day.",
    venueName: "WeWork Bonifacio High Street",
    address: "30th Street, Bonifacio Global City",
    city: "Taguig",
    region: "NCR",
    lat: 14.5530,
    lng: 121.0510,
    startAt: eventDate(13, 9),
    endAt: eventDate(13, 18),
    capacity: 80,
    priceCentavos: 150_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/ship-it-saturday",
    coverImage: "/images/tech-workshop.jpg",
    status: "published",
    bookings: { orders: 7, qty: [2, 3], span: [5, 165] },
  },
  {
    id: "pasig-river-night-market",
    host: "lila",
    title: "Pasig River Night Market",
    category: "Markets",
    summary: "Cancelled by the venue — every ticket holder is being refunded in full through HitPay.",
    description: "This market was cancelled because the riverside venue closed its event space for safety works. Guests who paid are listed for a refund and will be contacted directly by the host.\n\nWe are working on a replacement date for the same weekend and will email everyone before it goes live.",
    venueName: "Riverside Promenade",
    address: "Felix Avenue, Kapitolyo",
    city: "Pasig",
    region: "NCR",
    lat: 14.5964,
    lng: 121.0812,
    startAt: eventDate(7, 17),
    endAt: eventDate(7, 22),
    capacity: 250,
    priceCentavos: 15_000,
    hitPayPaymentLink: "https://hitpayapp.com/payment-link/pasig-river-night-market",
    coverImage: "/images/night-market.jpg",
    status: "cancelled",
    bookings: { orders: 0, qty: [1, 1], span: [0, 0] },
  },
];

const organizerEmail = hosts.maya.email;
const adminEmail = process.env.SEED_ADMIN_EMAIL || (emulator ? "admin@eventsphere.demo" : "");

const hostIds = {};
for (const [key, host] of Object.entries(hosts)) {
  hostIds[key] = await ensureAccount(host.email, host.password, host.profile);
  queue(db.collection("organizerSocials").doc(hostIds[key]), { ...host.socials, updatedAt: hoursAgo(between(20, 400)) });
}

if (adminEmail) {
  await ensureAccount(adminEmail, process.env.SEED_ADMIN_PASSWORD, {
    firstName: "EventSphere", lastName: "Admin", fullName: "EventSphere Admin", role: "admin", city: "Manila", phone: "",
  });
}

const attendees = [];
for (const [firstName, lastName, email, city, phone] of attendeeSeed) {
  attendees.push({
    id: await ensureAccount(email, process.env.SEED_ATTENDEE_PASSWORD, {
      firstName, lastName, fullName: `${firstName} ${lastName}`, role: "attendee", city, phone,
    }),
    firstName, lastName, email, phone,
  });
}
const demoAttendee = attendees[0];

const eventById = new Map(events.map((event) => [event.id, event]));
const orders = [];
const tickets = [];

for (const event of events) {
  event.organizerId = hostIds[event.host];
  event.organizerName = hosts[event.host].profile.fullName;
  event.soldCount = 0;
  event.reservedCount = 0;
}

function addOrder(event, attendee, { quantity, status, paymentProvider, hours, manual = false, refund = false }) {
  const createdAt = hoursAgo(hours);
  const order = {
    id: db.collection("orders").doc().id,
    reference: referenceNumber(),
    eventId: event.id,
    attendeeId: attendee.id,
    attendeeName: attendee.fullName || `${attendee.firstName} ${attendee.lastName}`,
    attendeeEmail: attendee.email,
    attendeePhone: attendee.phone,
    quantity,
    totalCentavos: event.priceCentavos * quantity,
    eventStartAt: event.startAt,
    status,
    paymentProvider,
    checkoutSessionId: paymentProvider === "hitpay" ? randomUUID() : null,
    expiresAt: null,
    createdAt,
    updatedAt: createdAt,
  };
  if (manual) order.paymentLink = event.hitPayPaymentLink;
  if (status === "paid") {
    order.paidAt = new Date(createdAt.getTime() + between(1, 40) * 60_000);
    order.updatedAt = order.paidAt;
  }
  if (refund) {
    order.refundRequestedBy = event.organizerId;
    order.refundRequestedAt = hoursAgo(between(8, 60));
    order.updatedAt = order.refundRequestedAt;
  }
  orders.push(order);
  return order;
}

function issueTickets(order, event, { checkedIn }) {
  for (let index = 0; index < order.quantity; index += 1) {
    const arrived = checkedIn && index < Math.ceil(order.quantity / 2);
    tickets.push({
      orderId: order.id,
      eventId: event.id,
      attendeeId: order.attendeeId,
      attendeeName: order.attendeeName,
      code: ticketCode(),
      status: arrived ? "checked_in" : "valid",
      createdAt: order.paidAt,
      ...(arrived ? { checkedInAt: new Date(event.startAt.getTime() + between(15, 150) * 60_000), checkedInBy: event.organizerId } : {}),
    });
  }
}

function bookPaidOrders(event, attendee) {
  const order = addOrder(event, attendee, {
    quantity: between(2, 3),
    status: "paid",
    paymentProvider: event.priceCentavos === 0 ? "free" : "hitpay",
    hours: between(event.bookings.span[0], event.bookings.span[1]),
  });
  issueTickets(order, event, { checkedIn: Boolean(event.bookings.past) });
  event.soldCount += order.quantity;
}

// The guest account books the hero event and the finished dinner first, so a
// fresh login already has a live QR pass and a checked-in pass in the wallet.
const hero = eventById.get("ceramics-at-art-in-island");
const past = eventById.get("harvest-table-dinner");
const soldOut = eventById.get("tawa-club-poblacion");
const cancelled = eventById.get("pasig-river-night-market");

for (const event of [hero, past]) {
  const order = addOrder(event, demoAttendee, {
    quantity: 2,
    status: "paid",
    paymentProvider: "hitpay",
    hours: event === hero ? 26 : 268,
  });
  issueTickets(order, event, { checkedIn: event === past });
  event.soldCount += order.quantity;
}

for (const event of events) {
  for (let index = 0; index < event.bookings.orders; index += 1) {
    bookPaidOrders(event, attendees[between(0, attendees.length - 1)]);
  }
  if (event.bookings.soldOut) event.capacity = event.soldCount;
}

// Payment requests the organizer still has to act on in the studio. The last one
// sits on a sold-out event, so it can only be flagged for a refund.
addOrder(hero, attendees[3], { quantity: 2, status: "pending_manual", paymentProvider: "hitpay_manual", hours: 5, manual: true });
addOrder(eventById.get("kape-manila-throwdown"), attendees[5], { quantity: 1, status: "pending_manual", paymentProvider: "hitpay_manual", hours: 9, manual: true });
addOrder(soldOut, attendees[2], { quantity: 2, status: "pending_manual", paymentProvider: "hitpay_manual", hours: 14, manual: true });

// Guests who paid for a market that was called off.
addOrder(cancelled, attendees[1], { quantity: 3, status: "refund_required", paymentProvider: "hitpay", hours: 40, refund: true });
addOrder(cancelled, attendees[6], { quantity: 2, status: "refund_required", paymentProvider: "hitpay", hours: 36, refund: true });
addOrder(cancelled, demoAttendee, { quantity: 1, status: "refund_required", paymentProvider: "hitpay", hours: 30, refund: true });

if (reset) {
  const removed = await purge(["events", "orders", "tickets", "savedEvents"]);
  console.log(`Cleared ${removed} existing documents.`);
}

for (const event of events) {
  const { host, bookings, ...doc } = event;
  queue(db.collection("events").doc(event.id), {
    ...doc,
    createdAt: hoursAgo(between(300, 1400)),
    updatedAt: hoursAgo(between(2, 90)),
  });
}
for (const { id, ...order} of orders) {
  queue(db.collection("orders").doc(id), order);
}
for (const ticket of tickets) {
  queue(db.collection("tickets").doc(), ticket);
}
for (const eventId of ["ilaw-manila-art-trail", "indie-on-the-river", "ship-it-saturday"]) {
  queue(db.collection("savedEvents").doc(`${demoAttendee.id}_${eventId}`), {
    userId: demoAttendee.id,
    eventId,
    createdAt: hoursAgo(between(1, 40)),
  });
}

const total = await flush();
const revenue = orders.filter((order) => order.status === "paid").reduce((sum, order) => sum + order.totalCentavos, 0);

console.log(`Seeded ${events.length} events, ${orders.length} orders, ${tickets.length} tickets in ${projectId} (${total} writes).`);
console.log(`Paid revenue across seeded bookings: PHP ${(revenue / 100).toLocaleString("en-PH")}.`);
console.log(`Organizer: ${organizerEmail}${emulator ? " / EventSphere123!" : ""}`);
console.log(`Guest wallet: ${demoAttendee.email}${emulator ? " / EventSphere123!" : ""}`);
console.log(`Co-organizers: ${hosts.diego.email}, ${hosts.lila.email}`);
if (adminEmail) console.log(`Admin: ${adminEmail}${emulator ? " / EventSphere123!" : ""}`);
